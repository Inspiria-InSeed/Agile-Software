import { Module } from '@nestjs/common';
import { IssuesController } from './issues.controller';
import { IssuesService } from './issues.service';
import { OverviewController } from './overview.controller';
import { OverviewService } from './overview.service';
import { DocumentsController } from './documents.controller';
import { DocumentsService } from './documents.service';
import { DocumentStorage } from './document-storage';
import { S3DocumentStorage } from './s3-document-storage';

@Module({
  controllers: [IssuesController, OverviewController, DocumentsController],
  providers: [
    IssuesService,
    OverviewService,
    DocumentsService,
    { provide: DocumentStorage, useClass: S3DocumentStorage },
  ],
})
export class ProjectContentModule {}
