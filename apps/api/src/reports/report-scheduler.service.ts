import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { CronJob } from 'cron';
import { customReportDefSchema } from '@smart-assets/shared';
import { PrismaService } from '../prisma/prisma.service';
import { ReportsService } from './reports.service';
import { ExcelService } from './excel.service';
import { MailService } from '../notifications/mail.service';

const JOB_PREFIX = 'report-template:';

/** Registers a cron job per scheduled report template; emails the Excel export. */
@Injectable()
export class ReportSchedulerService implements OnModuleInit {
  private readonly logger = new Logger(ReportSchedulerService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly registry: SchedulerRegistry,
    private readonly reports: ReportsService,
    private readonly excel: ExcelService,
    private readonly mail: MailService,
  ) {}

  async onModuleInit() {
    await this.reload().catch((e) =>
      this.logger.warn(`scheduler init skipped (db not ready?): ${e.message}`),
    );
  }

  async reload() {
    // drop existing template jobs
    for (const [name] of this.registry.getCronJobs()) {
      if (name.startsWith(JOB_PREFIX)) this.registry.deleteCronJob(name);
    }
    const templates = await this.prisma.reportTemplate.findMany({
      where: { scheduleEnabled: true, scheduleCron: { not: null } },
    });
    for (const t of templates) {
      try {
        const job = new CronJob(t.scheduleCron!, () => void this.runAndMail(t.id));
        this.registry.addCronJob(`${JOB_PREFIX}${t.id}`, job as any);
        job.start();
      } catch (e: any) {
        this.logger.warn(`invalid cron '${t.scheduleCron}' on template ${t.name}: ${e.message}`);
      }
    }
    this.logger.log(`scheduled ${templates.length} report template(s)`);
  }

  private async runAndMail(templateId: string) {
    const t = await this.prisma.reportTemplate.findUnique({ where: { id: templateId } });
    if (!t) return;
    try {
      const def = customReportDefSchema.parse(JSON.parse(t.definitionJson));
      const result = await this.reports.runCustom(def);
      const buf = await this.excel.fromReport(t.name, result);
      const recipients: string[] = t.recipients ? JSON.parse(t.recipients) : [];
      if (recipients.length) {
        await this.mail.send(
          recipients,
          `[Smart Assets] Scheduled report: ${t.name}`,
          `<p>Your scheduled report <b>${t.name}</b> is attached (${result.total} rows).</p>`,
          [{ filename: `${t.name.replace(/\W+/g, '-')}.xlsx`, content: buf }],
        );
      }
      await this.prisma.reportTemplate.update({
        where: { id: t.id },
        data: { lastRunAt: new Date() },
      });
    } catch (e: any) {
      this.logger.warn(`scheduled report ${t.name} failed: ${e.message}`);
    }
  }
}
