import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';

import type {
  DeviceListPayload,
  DevicePayload,
  DeviceRevocationsPayload,
} from '@remote-claude/contracts';

import {
  ApproveDeviceUseCase,
  DeviceViews,
  GetDeviceUseCase,
  ListDevicesUseCase,
  RegisterDeviceUseCase,
  everyDeviceRevoked,
  RenameDeviceUseCase,
  RevokeDeviceUseCase,
  RevokeDevicesUseCase,
} from '@application/auth';
import type { Device, UserId } from '@domain/auth';
import { LOGGER, type Logger } from '@shared/logging/logger';
import { ZodPipe } from '@shared/validation/zod.pipe';
import { BearerAuthGuard, CurrentAuthTime, CurrentUser } from '../auth/bearer.guard';
import { CallingDevice } from './calling-device';
import {
  registerDeviceSchema,
  renameDeviceSchema,
  revokeDevicesSchema,
  toDeviceDto,
  toDeviceListDto,
  toDeviceRevocationsDto,
} from './devices.dto';
import type { RegisterDeviceBody, RenameDeviceBody, RevokeDevicesBody } from './devices.dto';

/**
 * The installations of the app, and which of them may decide something.
 *
 * Every route answers a device in the same shape — the list's entry — so the screen and the app
 * read one thing (plan 17, B-09). The statuses are each load-bearing. `201` says a registration was
 * recorded — it does **not** say the device may do anything, which is why the body carries the
 * status and the app shows it. `403` is a device trying to approve a device. `404` is an id that
 * is not this user's, answered the same as one that does not exist: telling a caller that an id
 * exists and is not theirs is telling them an id exists.
 *
 * See docs/architecture/shared/08-authentication.md#device-e-o-canal-mobile.
 */
@Controller('devices')
@UseGuards(BearerAuthGuard)
export class DevicesController {
  constructor(
    @Inject(RegisterDeviceUseCase) private readonly register: RegisterDeviceUseCase,
    @Inject(ListDevicesUseCase) private readonly list: ListDevicesUseCase,
    @Inject(ApproveDeviceUseCase) private readonly approve: ApproveDeviceUseCase,
    @Inject(RevokeDeviceUseCase) private readonly revoke: RevokeDeviceUseCase,
    @Inject(GetDeviceUseCase) private readonly one: GetDeviceUseCase,
    @Inject(RenameDeviceUseCase) private readonly rename: RenameDeviceUseCase,
    @Inject(DeviceViews) private readonly views: DeviceViews,
    @Inject(RevokeDevicesUseCase) private readonly revokeMany: RevokeDevicesUseCase,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  /**
   * The app saying which installation it is. Idempotent: calling it again updates the row.
   *
   * `201` on both, and on purpose. The second call is not "nothing happened" — the name, the app
   * version and the push token are what it came to update, and answering `200` would make a client
   * branch on something that means the same thing.
   */
  @Post()
  @HttpCode(201)
  async create(
    @Body(new ZodPipe(registerDeviceSchema)) body: RegisterDeviceBody,
    @CurrentUser() userId: UserId,
  ): Promise<DevicePayload> {
    return this.answer(
      await this.register.execute({
        userId,
        installId: body.installId,
        name: body.name,
        platform: body.platform,
        appVersion: body.appVersion,
        pushToken: body.pushToken ?? null,
        locale: body.locale ?? null,
        model: body.model ?? null,
        osVersion: body.osVersion ?? null,
        notificationPermission: body.notificationPermission ?? null,
      }),
    );
  }

  /** This caller's devices — pending first, then by last access — and whether push can go out. */
  @Get()
  async read(@CurrentUser() userId: UserId): Promise<DeviceListPayload> {
    return toDeviceListDto(await this.list.execute(userId));
  }

  /** One device of this caller. Somebody else's answers exactly as one that does not exist. */
  @Get(':deviceId')
  async detail(
    @Param('deviceId') deviceId: string,
    @CurrentUser() userId: UserId,
  ): Promise<DevicePayload> {
    return toDeviceDto(await this.one.execute(userId, deviceId));
  }

  /**
   * The owner's label, or `null` to take it away (plan 17, D-03). Only the browser: a device asking
   * is `403`, for the reason a device may not approve one.
   */
  @Patch(':deviceId')
  @HttpCode(200)
  async relabel(
    @Param('deviceId') deviceId: string,
    @Body(new ZodPipe(renameDeviceSchema)) body: RenameDeviceBody,
    @CurrentUser() userId: UserId,
    @CallingDevice() callerInstallId: string | null,
  ): Promise<DevicePayload> {
    return this.answer(
      await this.rename.execute({ userId, deviceId, label: body.label, callerInstallId }),
    );
  }

  /**
   * Letting a device decide. Refused when the caller is itself a device (S-06), and — `401
   * STEP_UP_REQUIRED` — when the caller's login is not recent (plan 17, D-12): the token's
   * `auth_time`, read fresh from the guard on every request.
   */
  @Post(':deviceId/approval')
  @HttpCode(200)
  async allow(
    @Param('deviceId') deviceId: string,
    @CurrentUser() userId: UserId,
    @CallingDevice() callerInstallId: string | null,
    @CurrentAuthTime() authTime: Date | null,
  ): Promise<DevicePayload> {
    return this.answer(await this.approve.execute({ userId, deviceId, callerInstallId, authTime }));
  }

  /**
   * Taking a device out.
   *
   * `DELETE` on the approval rather than on the device, because the row stays: the record that a
   * phone was revoked, and when, is the point of revoking it.
   */
  @Delete(':deviceId/approval')
  @HttpCode(200)
  async deny(
    @Param('deviceId') deviceId: string,
    @CurrentUser() userId: UserId,
  ): Promise<DevicePayload> {
    return this.answer(await this.revoke.execute(userId, deviceId));
  }

  /**
   * Revoking — or refusing — several devices at once (plan 17, D-07), item by item over the same
   * revocation. `200` when every item was taken out (or already was); `207` when any was not found or
   * failed, each with its own envelope (doc 04, § Sucesso). A body out of bounds is `400` before
   * anything is revoked. No recent login asked: taking power away is never harder than giving it.
   *
   * Every failed item reaches the log here, at `error`, with what went wrong — the use case hands the
   * error back rather than throwing it, so the items after it still run.
   */
  @Post('revocations')
  async revokeAll(
    @Body(new ZodPipe(revokeDevicesSchema)) body: RevokeDevicesBody,
    @CurrentUser() userId: UserId,
    @Res({ passthrough: true }) response: Response,
  ): Promise<DeviceRevocationsPayload> {
    const results = await this.revokeMany.execute(userId, body.deviceIds);

    for (const failed of results.filter((result) => result.outcome === 'failed')) {
      this.logger.error(
        {
          op: 'device.revokeMany',
          layer: 'adapter',
          module: 'auth',
          deviceId: failed.deviceId,
          err: failed.error,
        },
        'a device of the batch could not be revoked',
      );
    }

    const every = everyDeviceRevoked(results);
    this.logger.debug(
      {
        op: 'device.revokeMany',
        layer: 'adapter',
        module: 'auth',
        items: results.length,
        outcomes: results.map((result) => result.outcome),
      },
      'device.revokeMany done',
    );

    response.status(every ? 200 : 207);
    return toDeviceRevocationsDto(results);
  }

  /** One device as every route answers it — with what is known about it that is not in its row. */
  private answer(device: Device): DevicePayload {
    return toDeviceDto(this.views.view(device));
  }
}
