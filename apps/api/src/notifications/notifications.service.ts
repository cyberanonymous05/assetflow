import { Injectable } from '@nestjs/common';
import { NotificationType } from '@smart-assets/shared';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from './mail.service';
import { NotificationsGateway } from './notifications.gateway';

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly gateway: NotificationsGateway,
  ) {}

  /** Creates the in-app row, pushes over WS, and emails if the user opted in. */
  async notify(userDbId: string, type: NotificationType, title: string, body?: string, link?: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userDbId } });
    if (!user) return;
    if (user.notifyInApp) {
      const row = await this.prisma.notification.create({
        data: { userId: userDbId, type, title, body: body ?? null, link: link ?? null },
      });
      this.gateway.pushToUser(userDbId, 'notification', row);
    }
    if (user.notifyEmail) {
      await this.mail.send(
        user.email,
        `[Smart Assets] ${title}`,
        `<p>${body ?? title}</p>${link ? `<p><a href="${link}">Open in Smart Assets</a></p>` : ''}`,
      );
    }
  }

  /** Notify every active user whose approveLevel >= level (pending approvals). */
  async notifyApprovers(level: number, type: NotificationType, title: string, body?: string, link?: string) {
    const approvers = await this.prisma.user.findMany({
      where: { approveLevel: { gte: level }, isActive: true },
      select: { id: true },
    });
    await Promise.all(approvers.map((a) => this.notify(a.id, type, title, body, link)));
  }

  list(userDbId: string, unreadOnly = false) {
    return this.prisma.notification.findMany({
      where: { userId: userDbId, ...(unreadOnly ? { readAt: null } : {}) },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async markRead(userDbId: string, ids: string[]) {
    await this.prisma.notification.updateMany({
      where: { userId: userDbId, id: { in: ids } },
      data: { readAt: new Date() },
    });
    return { ok: true };
  }

  async markAllRead(userDbId: string) {
    await this.prisma.notification.updateMany({
      where: { userId: userDbId, readAt: null },
      data: { readAt: new Date() },
    });
    return { ok: true };
  }
}
