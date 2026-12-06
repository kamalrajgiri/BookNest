
import { DataTypes, type QueryInterface } from 'sequelize';

export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.addColumn('payments', 'provider_selected', {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
  });

  await queryInterface.sequelize.query(`
    UPDATE payments
    SET provider_selected = TRUE
    WHERE pidx IS NOT NULL
       OR stripe_session_id IS NOT NULL
       OR status IN ('completed', 'failed')
  `);
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.removeColumn('payments', 'provider_selected');
}
