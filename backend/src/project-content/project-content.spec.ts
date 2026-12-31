import { ValidationPipe } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { jest } from '@jest/globals';
import request from 'supertest';
import { AppModule } from '../app.module';
import { AuthRateLimitService } from '../auth/auth-rate-limit.service';
import { TokenService } from '../auth/token.service';
import { PrismaService } from '../prisma/prisma.service';
import { DocumentStorage } from './document-storage';
import { createHash } from 'node:crypto';
import { HttpExceptionFilter } from '../common/filters/http-exception.filter';

describe('Sprint 1 stories, tasks and overview', () => {
  const originalEnv = process.env;
  const userId = '550e8400-e29b-41d4-a716-446655440010';
  const sessionId = '550e8400-e29b-41d4-a716-446655440011';
  const teamId = '550e8400-e29b-41d4-a716-446655440020';
  const projectId = '550e8400-e29b-41d4-a716-446655440030';
  const otherId = '550e8400-e29b-41d4-a716-446655440031';
  const storyId = '550e8400-e29b-41d4-a716-446655440040';
  const taskId = '550e8400-e29b-41d4-a716-446655440041';
  const date = new Date('2026-12-24T00:00:00Z');
  const project = {
    id: projectId,
    key: 'AS',
    title: 'Agile Software',
    owningTeamId: teamId,
    archivedAt: null,
  };
  const story = {
    id: storyId,
    projectId,
    issueNumber: 1,
    title: 'Create projects',
    description: 'As a teacher...',
    createdAt: date,
    updatedAt: date,
  };
  const task = {
    ...story,
    id: taskId,
    issueNumber: 2,
    status: 'TODO',
    priority: 'MEDIUM',
    assigneeId: null,
    dueDate: null,
    assignee: null,
    parentStory: null,
    sprintIssues: [],
  };

  let app: INestApplication;
  let token: string;
  let role: 'TEACHER' | 'STUDENT';
  let member: boolean;
  let leader: boolean;
  const fn = () => jest.fn<(...args: unknown[]) => Promise<unknown>>();
  const findFirst = fn();
  const issueFindFirst = fn();
  const issueFindMany = fn();
  const count = fn();
  const groupBy = fn();
  const create = fn();
  const auditCreate = fn();
  const sprintFindFirst = fn();
  const queryRaw = fn();
  const documentCreate = fn();
  const documentFindFirst = fn();
  const documentFindMany = fn();
  const documentFindUnique = fn();
  const documentCount = fn();
  const storage = { put: fn(), get: fn(), remove: fn() };
  const docBuffer = Buffer.from('%PDF-1.7\nTest PDF');
  const docId = '550e8400-e29b-41d4-a716-446655440080';
  const docRow = {
    id: docId,
    projectId,
    filename: 'requirements.pdf',
    mediaType: 'application/pdf',
    sizeBytes: BigInt(docBuffer.length),
    uploadedBy: userId,
    createdAt: date,
    uploader: { id: userId, name: 'Teacher' },
  };
  const tx = {
    project: { findFirst },
    issue: {
      create,
      findMany: issueFindMany,
      findFirst: issueFindFirst,
      count,
      groupBy,
    },
    auditLog: { create: auditCreate },
    projectDocument: {
      create: documentCreate,
      findFirst: documentFindFirst,
      findMany: documentFindMany,
      findUnique: documentFindUnique,
      count: documentCount,
    },
    sprint: { findFirst: sprintFindFirst },
    $queryRaw: queryRaw,
  };
  const prisma = {
    ...tx,
    user: {
      findUnique: jest.fn(async () => ({ globalRole: role, status: 'ACTIVE' })),
    },
    team: {
      findUnique: jest.fn(async () => ({
        leaderId: leader ? userId : null,
        memberships: member ? [{ id: userId }] : [],
      })),
    },
    project: {
      ...tx.project,
      findUnique: jest.fn(async () => ({ owningTeamId: teamId })),
    },
    issue: {
      ...tx.issue,
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) => ({
        type: where.id === storyId ? 'STORY' : 'TASK',
        assigneeId: null,
        status: 'TODO',
        archivedAt: null,
        project: { owningTeamId: teamId },
      })),
    },
    $transaction: jest.fn(
      async (
        operation:
          ((client: typeof tx) => Promise<unknown>) | Promise<unknown>[],
      ) =>
        typeof operation === 'function'
          ? operation(tx)
          : Promise.all(operation),
    ),
    $queryRaw: jest.fn(async () => [{ id: sessionId }]),
    $executeRaw: jest.fn(async () => 0),
  };
  beforeAll(async () => {
    process.env = {
      ...originalEnv,
      NODE_ENV: 'development',
      LOGIN_ENABLED: 'true',
      REGISTRATION_ENABLED: 'false',
      PORT: '3000',
      CORS_ORIGINS: 'http://localhost:5173',
      JWT_SECRET: 'ab'.repeat(32),
      JWT_EXPIRES_IN: '15m',
      AUTH_RATE_LIMIT_SECRET: 'cd'.repeat(32),
      REGISTRATION_OTP_SECRET: 'ef'.repeat(32),
      REGISTRATION_RATE_LIMIT_SECRET: '12'.repeat(32),
    };
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule.forRoot()],
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideProvider(AuthRateLimitService)
      .useValue({ reserveIp: jest.fn() })
      .overrideProvider(DocumentStorage)
      .useValue(storage)
      .compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalFilters(new HttpExceptionFilter());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    token = (
      await new TokenService(new JwtService()).issueAccessToken(
        userId,
        sessionId,
        new Date(Date.now() + 3600000),
      )
    ).accessToken;
  });

  beforeEach(() => {
    jest.resetAllMocks();
    role = 'TEACHER';
    member = true;
    leader = false;
    prisma.user.findUnique.mockImplementation(async () => ({
      globalRole: role,
      status: 'ACTIVE',
    }));
    prisma.team.findUnique.mockImplementation(async () => ({
      leaderId: leader ? userId : null,
      memberships: member ? [{ id: userId }] : [],
    }));
    prisma.project.findUnique.mockResolvedValue({ owningTeamId: teamId });
    prisma.issue.findUnique.mockImplementation(async ({ where }) => ({
      type: where.id === storyId ? 'STORY' : 'TASK',
      assigneeId: null,
      status: 'TODO',
      archivedAt: null,
      project: { owningTeamId: teamId },
    }));
    prisma.$transaction.mockImplementation(async (op) =>
      typeof op === 'function' ? op(tx) : Promise.all(op),
    );
    prisma.$queryRaw.mockResolvedValue([{ id: sessionId }]);
    prisma.$executeRaw.mockResolvedValue(0);
    findFirst.mockResolvedValue(project);
    queryRaw
      .mockResolvedValueOnce([{ key: 'AS', archivedAt: null }])
      .mockResolvedValueOnce([{ issueNumber: 1 }]);
    create.mockResolvedValue(story);
    auditCreate.mockResolvedValue({});
    issueFindMany.mockResolvedValue([story]);
    issueFindFirst.mockResolvedValue(story);
    count.mockResolvedValue(1);
    groupBy.mockResolvedValue([]);
    sprintFindFirst.mockResolvedValue(null);
    documentCreate.mockResolvedValue(docRow);
    documentFindFirst.mockResolvedValue({
      ...docRow,
      storageKey: docId,
      checksum: createHash('sha256').update(docBuffer).digest('hex'),
    });
    documentFindMany.mockResolvedValue([docRow]);
    documentFindUnique.mockResolvedValue(null);
    documentCount.mockResolvedValue(1);
    storage.put.mockResolvedValue(undefined);
    storage.get.mockResolvedValue(docBuffer);
    storage.remove.mockResolvedValue(undefined);
  });

  afterAll(async () => {
    await app?.close();
    process.env = originalEnv;
  });

  const path = (suffix: string) => `/api/projects/${projectId}/${suffix}`;
  const get = (suffix: string) =>
    request(app.getHttpServer())
      .get(path(suffix))
      .set('Authorization', `Bearer ${token}`);
  const post = () =>
    request(app.getHttpServer())
      .post(path('stories'))
      .set('Authorization', `Bearer ${token}`);

  it('creates a trimmed story with a server-allocated key and audit event', async () => {
    const res = await post()
      .send({ title: '  Create projects  ', description: 'As a teacher...' })
      .expect(201);
    expect(res.body.key).toBe('AS-001');
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          title: 'Create projects',
          type: 'STORY',
          issueNumber: 1,
          projectId,
        }),
      }),
    );
    expect(auditCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'STORY_CREATED',
          targetId: storyId,
          actorId: userId,
        }),
      }),
    );
    expect(res.body.status).toBeUndefined();
  });

  it('requires authentication and rejects students and leaders creating stories', async () => {
    await request(app.getHttpServer())
      .post(path('stories'))
      .send({ title: 'Test' })
      .expect(401);
    role = 'STUDENT';
    leader = true;
    await post().send({ title: 'Test' }).expect(403);
    expect(create).not.toHaveBeenCalled();
  });

  it('rejects empty titles and client-selected issue numbers', async () => {
    await post().send({ title: ' ' }).expect(400);
    await post().send({ title: 'Test', issueNumber: 99 }).expect(400);
  });

  it('rejects story creation in an archived project', async () => {
    queryRaw.mockReset().mockResolvedValue([{ key: 'AS', archivedAt: date }]);
    await post().send({ title: 'Test' }).expect(409);
    expect(create).not.toHaveBeenCalled();
  });

  it('does not report success when the audit write fails', async () => {
    auditCreate.mockRejectedValue(new Error('audit failed'));
    await post().send({ title: 'Test' }).expect(500);
  });

  it('searches by exact key and uses the same filter for list and count', async () => {
    const res = await get('stories?search=AS-001&page=1&limit=5').expect(200);
    expect(res.body.items[0].key).toBe('AS-001');
    expect(issueFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          AND: [
            { type: 'STORY' },
            { projectId, archivedAt: null },
            { OR: expect.arrayContaining([{ issueNumber: 1 }]) },
          ],
        },
        skip: 0,
        take: 5,
      }),
    );
    expect(count).toHaveBeenCalledWith({
      where: (issueFindMany.mock.calls[0][0] as { where: unknown }).where,
    });
  });

  it('does not let ordinary students or other teams read stories', async () => {
    role = 'STUDENT';
    await get('stories').expect(403);
    leader = true;
    member = false;
    await get('stories').expect(404);
    expect(issueFindMany).not.toHaveBeenCalled();
  });

  it('reads story details and constrains both resource and parent project', async () => {
    await get(`stories/${storyId}`).expect(200);
    expect(issueFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          AND: [
            { type: 'STORY' },
            { id: storyId, projectId, archivedAt: null },
          ],
        },
      }),
    );
    issueFindFirst.mockResolvedValue(null);
    await get(`stories/${storyId}`).expect(404);
  });

  it('lists teacher tasks with status and assignee filters', async () => {
    issueFindMany.mockResolvedValue([task]);
    const res = await get(`tasks?status=TODO&assigneeId=${userId}`).expect(200);
    expect(res.body.items[0]).toMatchObject({
      key: 'AS-002',
      status: 'TODO',
      story: null,
      sprint: null,
    });
    expect(issueFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          AND: [
            { type: 'TASK' },
            { projectId, archivedAt: null, status: 'TODO', assigneeId: userId },
            {},
          ],
        },
      }),
    );
    await get('tasks?status=INVALID').expect(400);
  });

  it('applies student task scope to both the list and its count', async () => {
    role = 'STUDENT';
    issueFindMany.mockResolvedValue([task]);
    await get('tasks').expect(200);
    expect(issueFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          AND: [
            expect.objectContaining({
              type: 'TASK',
              OR: expect.arrayContaining([
                { assigneeId: userId },
                { assigneeId: null, archivedAt: null, status: 'TODO' },
              ]),
            }),
            expect.objectContaining({ projectId }),
            {},
          ],
        },
      }),
    );
  });

  it('does not return a linked story or sprint from another project', async () => {
    issueFindFirst.mockResolvedValue({
      ...task,
      parentStory: {
        ...story,
        projectId: otherId,
        type: 'STORY',
        archivedAt: null,
      },
      sprintIssues: [
        {
          sprint: {
            id: otherId,
            projectId: otherId,
            name: 'Other',
            status: 'ACTIVE',
          },
        },
      ],
    });
    const res = await get(`tasks/${taskId}`).expect(200);
    expect(res.body).toMatchObject({ story: null, sprint: null });
  });

  it('returns real zero-safe progress with no active sprint for a new project', async () => {
    count.mockResolvedValue(0);
    queryRaw.mockReset().mockResolvedValue([]);
    const res = await get('overview').expect(200);
    expect(res.body).toMatchObject({
      storyCount: 0,
      taskCount: 0,
      percentComplete: 0,
      currentSprint: null,
      recentWorkUpdates: [],
      project: { status: 'NOT_STARTED' },
    });
  });

  it('calculates progress counts from actual task and active sprint data', async () => {
    groupBy
      .mockResolvedValueOnce([
        { status: 'TODO', _count: { _all: 2 } },
        { status: 'DONE', _count: { _all: 3 } },
      ])
      .mockResolvedValueOnce([
        { status: 'DONE', _count: { _all: 1 } },
        { status: 'IN_REVIEW', _count: { _all: 1 } },
      ]);
    sprintFindFirst.mockResolvedValue({
      id: otherId,
      name: 'Sprint 1',
      status: 'ACTIVE',
    });
    queryRaw.mockReset().mockResolvedValue([{ action: 'STORY_CREATED' }]);
    const res = await get('overview').expect(200);
    expect(res.body).toMatchObject({
      taskCount: 5,
      percentComplete: 60,
      currentSprint: {
        progress: { total: 2, percentComplete: 50, inReview: 1 },
      },
      recentWorkUpdates: [{ action: 'STORY_CREATED' }],
    });
    expect(groupBy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          sprintIssues: { some: { sprintId: otherId, removedAt: null } },
        }),
      }),
    );
  });

  it('returns only the student progress summary, without supervisor history', async () => {
    role = 'STUDENT';
    findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: projectId, archivedAt: null });
    groupBy.mockResolvedValueOnce([
      { status: 'DONE', _count: { _all: 1 } },
      { status: 'TODO', _count: { _all: 3 } },
    ]).mockResolvedValueOnce([{ status: 'DONE', _count: { _all: 1 } }]);
    sprintFindFirst.mockResolvedValue({ id: otherId, name: 'Sprint 2', status: 'ACTIVE' });
    const res = await get('overview').expect(200);
    expect(res.body).toMatchObject({
      project: { id: projectId, archivedAt: null },
      percentComplete: 25,
      currentSprint: { progress: { done: 1, total: 1 } },
      recentWorkUpdates: [],
    });
    expect(res.body).not.toHaveProperty('storyCount');
    expect(res.body).not.toHaveProperty('taskProgress');
    expect(findFirst).toHaveBeenNthCalledWith(1, expect.objectContaining({
      where: { AND: [{ id: projectId }, { owningTeam: { leaderId: userId, memberships: { some: { userId } } } }] },
    }));
    expect(findFirst).toHaveBeenLastCalledWith({
      where: { id: projectId, owningTeam: { memberships: { some: { userId } } } },
      select: { id: true, archivedAt: true },
    });
    await get('overview/updates').expect(403);
    expect(queryRaw).not.toHaveBeenCalled();
    expect(count).not.toHaveBeenCalled();
  });

  it('hides another team’s project and rechecks membership after the guard', async () => {
    role = 'STUDENT';
    member = false;
    await get('overview').expect(404);
    expect(findFirst).not.toHaveBeenCalled();
    member = true;
    findFirst.mockResolvedValue(null);
    await get('overview').expect(404);
    expect(groupBy).not.toHaveBeenCalled();
    expect(queryRaw).not.toHaveBeenCalled();
  });

  it('allows the appointed leader to page beyond the latest ten updates', async () => {
    role = 'STUDENT';
    leader = true;
    const events = [{ id: otherId, action: 'TEAM_MEMBERS_ADDED' }];
    queryRaw.mockReset().mockResolvedValueOnce(events).mockResolvedValueOnce([{ total: 11 }]);
    const res = await get('overview/updates?page=2&limit=10').expect(200);
    expect(res.body).toEqual({ items: events, total: 11, page: 2, limit: 10 });
    expect(queryRaw.mock.calls[0][1]).toMatchObject({ values: [projectId] });
    expect(queryRaw.mock.calls[0].slice(2)).toEqual([10, 10]);
  });

  it('limits the overview to six events and validates history pagination', async () => {
    queryRaw.mockReset().mockResolvedValue([]);
    await get('overview').expect(200);
    expect(queryRaw.mock.calls[0].slice(2)).toEqual([6, 0]);
    await get('overview/updates?limit=101').expect(400);
    await get('overview/updates?page=0').expect(400);
    expect(queryRaw).toHaveBeenCalledTimes(1);
  });

  const upload = () =>
    request(app.getHttpServer())
      .post(path('documents'))
      .set('Authorization', `Bearer ${token}`);

  it('uploads a private file and stores audit and safe metadata', async () => {
    queryRaw.mockReset().mockResolvedValue([{ archivedAt: null }]);
    const res = await upload()
      .attach('files', docBuffer, {
        filename: 'requirements.pdf',
        contentType: 'application/pdf',
      })
      .expect(201);
    expect(res.body.items[0]).toMatchObject({
      filename: 'requirements.pdf',
      sizeBytes: docBuffer.length,
      uploader: { name: 'Teacher' },
    });
    expect(res.body.items[0].storageKey).toBeUndefined();
    expect(storage.put).toHaveBeenCalledWith(
      expect.stringMatching(/^[0-9a-f-]{36}$/),
      docBuffer,
      'application/pdf',
    );
    expect(documentCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          projectId,
          uploadedBy: userId,
          checksum: createHash('sha256').update(docBuffer).digest('hex'),
        }),
      }),
    );
    expect(auditCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'DOCUMENT_UPLOADED',
          targetType: 'PROJECT_DOCUMENT',
        }),
      }),
    );
  });

  it('rejects nonmembers before writing to storage', async () => {
    role = 'STUDENT';
    member = false;
    await upload().attach('files', docBuffer, 'requirements.pdf').expect(404);
    expect(storage.put).not.toHaveBeenCalled();
  });

  it('allows a student member to upload a project document', async () => {
    role = 'STUDENT';
    queryRaw.mockReset().mockResolvedValue([{ archivedAt: null }]);
    await upload().attach('files', docBuffer, 'requirements.pdf').expect(201);
    expect(storage.put).toHaveBeenCalledTimes(1);
  });

  it('rejects empty uploads, forbidden extensions and disguised files', async () => {
    await upload().send({}).expect(400);
    await upload().attach('files', Buffer.from('exe'), 'bad.exe').expect(400);
    await upload()
      .attach('files', Buffer.from('not a pdf'), 'fake.pdf')
      .expect(400);
    expect(storage.put).not.toHaveBeenCalled();
  });

  it('rejects a sixth file and an oversized file before storage', async () => {
    const batch = upload();
    for (let i = 0; i < 6; i++)
      batch.attach('files', docBuffer, `file-${i}.pdf`);
    await batch.expect(400);
    await upload()
      .attach('files', Buffer.alloc(10 * 1024 * 1024 + 1, 65), 'large.txt')
      .expect(413);
    expect(storage.put).not.toHaveBeenCalled();
  });

  it('does not store metadata if remote object upload fails', async () => {
    storage.put.mockRejectedValue(new Error('provider failed'));
    await upload().attach('files', docBuffer, 'requirements.pdf').expect(500);
    expect(documentCreate).not.toHaveBeenCalled();
    expect(storage.remove).toHaveBeenCalledTimes(1);
  });

  it('cleans up an uncommitted object after a failed audit write', async () => {
    queryRaw.mockReset().mockResolvedValue([{ archivedAt: null }]);
    auditCreate.mockRejectedValue(new Error('audit failed'));
    await upload().attach('files', docBuffer, 'requirements.pdf').expect(500);
    expect(storage.remove).toHaveBeenCalledTimes(1);
  });

  it('preserves an object if its metadata was committed despite an ambiguous error', async () => {
    queryRaw.mockReset().mockResolvedValue([{ archivedAt: null }]);
    auditCreate.mockRejectedValue(new Error('unknown database outcome'));
    documentFindUnique.mockResolvedValue({ id: docId });
    await upload().attach('files', docBuffer, 'requirements.pdf').expect(500);
    expect(storage.remove).not.toHaveBeenCalled();
  });

  it('lists searchable safe document metadata without bigint or storage keys', async () => {
    const res = await get('documents?search=requirements').expect(200);
    expect(res.body.items[0]).toMatchObject({
      filename: 'requirements.pdf',
      sizeBytes: docBuffer.length,
    });
    expect(res.body.items[0].storageKey).toBeUndefined();
    expect(documentFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          projectId,
          project: {},
          filename: { contains: 'requirements', mode: 'insensitive' },
        },
      }),
    );
  });

  it('downloads only a document under the requested project as an attachment', async () => {
    const res = await get(`documents/${docId}/download`).expect(200);
    expect(res.headers['content-disposition']).toContain('attachment;');
    expect(res.headers['content-disposition']).toContain('requirements.pdf');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.body).toEqual(docBuffer);
    expect(documentFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: docId, projectId, project: {} } }),
    );
    documentFindFirst.mockResolvedValue(null);
    await get(`documents/${docId}/download`).expect(404);
    expect(storage.get).toHaveBeenCalledTimes(1);
  });

  it('refuses to return corrupt stored content', async () => {
    storage.get.mockResolvedValue(Buffer.from('corrupt'));
    await get(`documents/${docId}/download`).expect(503);
  });
});
