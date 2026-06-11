import { Injectable, Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST ?? 'localhost',
    port: Number(process.env.SMTP_PORT ?? 1025),
    // dev (MailHog) runs plaintext; real relays should set SMTP_SECURE/SMTP_USER
    secure: process.env.SMTP_SECURE === 'true',
    requireTLS: process.env.SMTP_REQUIRE_TLS === 'true',
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS ?? '' }
      : undefined,
  });

  async send(to: string | string[], subject: string, html: string, attachments?: { filename: string; content: Buffer }[]) {
    try {
      await this.transport.sendMail({
        from: process.env.SMTP_FROM ?? 'smart-assets@example.com',
        to,
        subject,
        html,
        attachments,
      });
    } catch (e: any) {
      this.logger.warn(`mail send failed: ${e.message}`);
    }
  }
}
