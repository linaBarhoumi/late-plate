import { MigrationInterface, QueryRunner } from "typeorm";

export class AddDeliveriesAndPayments1796036528011 implements MigrationInterface {
    name = 'AddDeliveriesAndPayments1796036528011'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."deliveries_status_enum" AS ENUM('requested', 'assigned', 'picked_up', 'delivered', 'cancelled')`);
        await queryRunner.query(`CREATE TABLE "deliveries" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "status" "public"."deliveries_status_enum" NOT NULL DEFAULT 'requested', "delivery_address" text NOT NULL, "delivery_fee" numeric(10,3) NOT NULL, "picked_up_at" TIMESTAMP WITH TIME ZONE, "delivered_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "reservation_id" uuid NOT NULL, "courier_id" uuid, CONSTRAINT "REL_831fdca48e257d74191df61e5f" UNIQUE ("reservation_id"), CONSTRAINT "PK_a6ef225c5c5f0974e503bfb731f" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."payments_method_enum" AS ENUM('card', 'cash')`);
        await queryRunner.query(`CREATE TYPE "public"."payments_status_enum" AS ENUM('pending', 'paid', 'failed', 'refunded')`);
        await queryRunner.query(`CREATE TABLE "payments" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "method" "public"."payments_method_enum" NOT NULL, "amount" numeric(10,3) NOT NULL, "status" "public"."payments_status_enum" NOT NULL DEFAULT 'pending', "provider_reference" character varying, "paid_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "reservation_id" uuid NOT NULL, CONSTRAINT "PK_197ab7af18c93fbb0c9b28b4a59" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."reservations_fulfillment_type_enum" AS ENUM('pickup', 'delivery')`);
        await queryRunner.query(`ALTER TABLE "reservations" ADD "fulfillment_type" "public"."reservations_fulfillment_type_enum" NOT NULL DEFAULT 'pickup'`);
        await queryRunner.query(`ALTER TABLE "deliveries" ADD CONSTRAINT "FK_831fdca48e257d74191df61e5fc" FOREIGN KEY ("reservation_id") REFERENCES "reservations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "deliveries" ADD CONSTRAINT "FK_f493740b001c8c700ded5bc2128" FOREIGN KEY ("courier_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "payments" ADD CONSTRAINT "FK_9ed5ff4942e09edfd44ee0ccf01" FOREIGN KEY ("reservation_id") REFERENCES "reservations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "payments" DROP CONSTRAINT "FK_9ed5ff4942e09edfd44ee0ccf01"`);
        await queryRunner.query(`ALTER TABLE "deliveries" DROP CONSTRAINT "FK_f493740b001c8c700ded5bc2128"`);
        await queryRunner.query(`ALTER TABLE "deliveries" DROP CONSTRAINT "FK_831fdca48e257d74191df61e5fc"`);
        await queryRunner.query(`ALTER TABLE "reservations" DROP COLUMN "fulfillment_type"`);
        await queryRunner.query(`DROP TYPE "public"."reservations_fulfillment_type_enum"`);
        await queryRunner.query(`DROP TABLE "payments"`);
        await queryRunner.query(`DROP TYPE "public"."payments_status_enum"`);
        await queryRunner.query(`DROP TYPE "public"."payments_method_enum"`);
        await queryRunner.query(`DROP TABLE "deliveries"`);
        await queryRunner.query(`DROP TYPE "public"."deliveries_status_enum"`);
    }

}