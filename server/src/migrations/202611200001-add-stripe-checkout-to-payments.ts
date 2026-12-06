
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
    unique: true,
  });
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.removeColumn('payments', 'stripe_session_id');

  await queryInterface.changeColumn('payments', 'provider', {
    type: DataTypes.ENUM('khalti'),
    allowNull: false,
    defaultValue: 'khalti',
  });
}
