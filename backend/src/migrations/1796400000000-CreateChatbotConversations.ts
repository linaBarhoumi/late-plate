import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateChatbotConversations1796400000000 implements MigrationInterface {
  name = 'CreateChatbotConversations1796400000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "chatbot_conversations" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "user_id" uuid NOT NULL,
        "history" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_chatbot_conversations" PRIMARY KEY ("id"),
        CONSTRAINT "FK_chatbot_conversations_user" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_chatbot_conversations_user_updated" ON "chatbot_conversations" ("user_id", "updated_at")`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_chatbot_conversations_user_updated"`);
    await queryRunner.query(`DROP TABLE "chatbot_conversations"`);
  }
}
