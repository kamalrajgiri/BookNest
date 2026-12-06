
import { type QueryInterface } from 'sequelize';

export async function up(
  queryInterface: QueryInterface
): Promise<void> {
  await queryInterface.sequelize.query(`
    INSERT INTO payment_attempts (
      payment_id,
      provider,
      status,
      pidx,
      stripe_session_id,
      transaction_id,
      payment_url,
      expires_at,
      created_at,
      updated_at
    )
    SELECT
      id,
      provider,
      status,
      pidx,
      stripe_session_id,
      transaction_id,
      payment_url,
      expires_at,
      created_at,
      updated_at
    FROM payments
    WHERE provider_selected = TRUE
  `);
}

export async function down(
  queryInterface: QueryInterface
): Promise<void> {
  await queryInterface.sequelize.query(`
    DELETE FROM payment_attempts
  `);
}
