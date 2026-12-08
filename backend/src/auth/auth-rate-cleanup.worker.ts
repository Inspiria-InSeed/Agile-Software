import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import {
  AuthRateCleanupService,
} from './auth-rate-cleanup.service';

@Injectable()
export class AuthRateCleanupWorker
  implements
    OnApplicationBootstrap,
    OnModuleDestroy
{
  private readonly logger =
    new Logger(AuthRateCleanupWorker.name);

  private timer?: NodeJS.Timeout;

  private running?: Promise<void>;

  constructor(
    private readonly cleanup:
      AuthRateCleanupService,
  ) {}

  onApplicationBootstrap(): void {
    this.timer = setInterval(() => {
      if (!this.running) {
        this.running =
          this.runCleanup().finally(() => {
            this.running = undefined;
          });
      }
    }, 60_000);

    this.timer.unref();
  }

  async onModuleDestroy(): Promise<void> {
    if (this.timer) {
      clearInterval(this.timer);
    }

    await this.running;
  }

  private async runCleanup(): Promise<void> {
    try {
      await this.cleanup.cleanupExpiredEvents();
    } catch {
      this.logger.warn(
        'Authentication rate-event cleanup failed',
      );
    }
  }
}