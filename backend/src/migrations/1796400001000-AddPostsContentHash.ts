import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPostsContentHash1796400001000 implements MigrationInterface {
  name = 'AddPostsContentHash1796400001000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS content_hash character varying(64)',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE public.posts DROP COLUMN IF EXISTS content_hash',
    );
  }
}
