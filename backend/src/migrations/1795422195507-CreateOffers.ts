import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateOffers1795422195507 implements MigrationInterface {
    name = 'CreateOffers1795422195507'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."offers_type_enum" AS ENUM('surprise_basket', 'product')`);
        await queryRunner.query(`CREATE TYPE "public"."offers_status_enum" AS ENUM('active', 'sold_out', 'expired', 'cancelled')`);
        await queryRunner.query(`CREATE TABLE "offers" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "type" "public"."offers_type_enum" NOT NULL, "title" character varying NOT NULL, "description" text, "discounted_price" numeric(10,3) NOT NULL, "original_price" numeric(10,3) NOT NULL, "quantity_available" integer NOT NULL, "pickup_start" TIMESTAMP WITH TIME ZONE NOT NULL, "pickup_end" TIMESTAMP WITH TIME ZONE NOT NULL, "diet" character varying, "image_url" character varying, "status" "public"."offers_status_enum" NOT NULL DEFAULT 'active', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "shop_id" uuid NOT NULL, CONSTRAINT "PK_4c88e956195bba85977da21b8f4" PRIMARY KEY ("id"))`);
        await queryRunner.query(`ALTER TABLE "offers" ADD CONSTRAINT "FK_7b24bcb9a291c85b7469906b254" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "offers" DROP CONSTRAINT "FK_7b24bcb9a291c85b7469906b254"`);
        await queryRunner.query(`DROP TABLE "offers"`);
        await queryRunner.query(`DROP TYPE "public"."offers_status_enum"`);
        await queryRunner.query(`DROP TYPE "public"."offers_type_enum"`);
    }

}
