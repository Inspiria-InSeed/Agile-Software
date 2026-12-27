/**
 * FILE GUIDE
 * Schedules the rate-event cleanup once per minute, prevents overlapping runs in this
 * worker and waits for an in-progress run on shutdown.
 */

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
  OnModuleDestroy {
  private readonly logger =
    new Logger(AuthRateCleanupWorker.name);

  private timer?: NodeJS.Timeout;

  private running?: Promise<void>;

  constructor(
    private readonly cleanup: AuthRateCleanupService,
  ) { }

  // Start the timer after Nest initializes the application.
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

  // Stop the timer and wait for any cleanup already running.
  async onModuleDestroy(): Promise<void> {
    if (this.timer) {
      clearInterval(this.timer);
    }

    await this.running;
  }

  // Run cleanup and log a generic warning if the job fails.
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
