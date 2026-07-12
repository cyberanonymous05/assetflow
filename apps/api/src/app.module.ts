import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { GraphQLModule } from '@nestjs/graphql';
import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ServeStaticModule } from '@nestjs/serve-static';
import { PrismaModule } from './prisma/prisma.module';
import { RedisModule } from './redis/redis.module';
import { AuthModule } from './auth/auth.module';
import { AuditModule } from './audit/audit.module';
import { StorageModule } from './storage/storage.module';
import { NotificationsModule } from './notifications/notifications.module';
import { MastersModule } from './masters/masters.module';
import { HierarchyModule } from './hierarchy/hierarchy.module';
import { UsersModule } from './users/users.module';
import { AssetsModule } from './assets/assets.module';
import { ApprovalsModule } from './approvals/approvals.module';
import { LoansModule } from './loans/loans.module';
import { ImportsModule } from './imports/imports.module';
import { ReportsModule } from './reports/reports.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { MaintenanceModule } from './maintenance/maintenance.module';
import { AuditCyclesModule } from './audit-cycles/audit-cycles.module';
import { ScansModule } from './scans/scans.module';
import { SearchModule } from './search/search.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { SettingsModule } from './settings/settings.module';
import { BookingsModule } from './bookings/bookings.module';
import { AssetsResolver } from './graphql/assets.resolver';
import { HealthController } from './health.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 300 }]),
    // single-service deployment: set WEB_DIST to the built web app (apps/web/dist)
    // and the API serves the PWA itself — no separate web server needed
    ...(process.env.WEB_DIST
      ? [
          ServeStaticModule.forRoot({
            rootPath: process.env.WEB_DIST,
            exclude: ['/api/{*splat}', '/graphql', '/health'],
            // the SPA route /assets collides with vite's assets/ dir — let the
            // index.html fallback win instead of a directory redirect
            serveStaticOptions: { redirect: false },
          }),
        ]
      : []),
    GraphQLModule.forRoot<ApolloDriverConfig>({
      driver: ApolloDriver,
      autoSchemaFile: true,
      path: '/graphql',
      playground: process.env.NODE_ENV !== 'production',
      introspection: process.env.NODE_ENV !== 'production',
    }),
    PrismaModule,
    RedisModule,
    AuthModule,
    AuditModule,
    StorageModule,
    NotificationsModule,
    MastersModule,
    HierarchyModule,
    UsersModule,
    AssetsModule,
    ApprovalsModule,
    LoansModule,
    ImportsModule,
    ReportsModule,
    DashboardModule,
    MaintenanceModule,
    AuditCyclesModule,
    ScansModule,
    SearchModule,
    AnalyticsModule,
    SettingsModule,
    BookingsModule,
  ],
  controllers: [HealthController],
  providers: [AssetsResolver, { provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
