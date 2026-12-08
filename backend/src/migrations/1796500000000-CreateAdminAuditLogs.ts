import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAdminAuditLogs1796500000000 implements MigrationInterface {
  name = 'CreateAdminAuditLogs1796500000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE "admin_audit_logs" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "admin_id" uuid NOT NULL,
      "action" character varying(80) NOT NULL,
      "target_type" character varying(40) NOT NULL,
      "target_id" uuid NOT NULL,
      "details" jsonb NOT NULL DEFAULT '{}'::jsonb,
      "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      CONSTRAINT "PK_admin_audit_logs_id" PRIMARY KEY ("id"),
      CONSTRAINT "FK_admin_audit_logs_admin" FOREIGN KEY ("admin_id") REFERENCES "users"("id") ON DELETE RESTRICT
    )`);
    await queryRunner.query('CREATE INDEX "IDX_admin_audit_logs_created_at" ON "admin_audit_logs" ("created_at" DESC)');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE "admin_audit_logs"');
  }
}
