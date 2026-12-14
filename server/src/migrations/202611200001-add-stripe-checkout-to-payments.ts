
import { DataTypes, type QueryInterface } from 'sequelize';

export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.changeColumn('payments', 'provider', {
    type: DataTypes.ENUM('khalti', 'stripe'),
    allowNull: false,
    defaultValue: 'khalti',
  });

  await queryInterface.addColumn('payments', 'stripe_session_id', {
    type: DataTypes.STRING(255),
    allowNull: true,
  });

  await queryInterface.addIndex('payments', ['stripe_session_id'], {
    unique: true,
    name: 'payments_stripe_session_id_unique',
  });
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.removeIndex(
    'payments',
    'payments_stripe_session_id_unique'
  );

  await queryInterface.removeColumn('payments', 'stripe_session_id');

  await queryInterface.changeColumn('payments', 'provider', {
    type: DataTypes.ENUM('khalti'),
    allowNull: false,
    defaultValue: 'khalti',
  });
}
