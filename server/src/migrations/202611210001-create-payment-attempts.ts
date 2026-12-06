
import {
  DataTypes,
  type QueryInterface,
} from 'sequelize';

export async function up(
  queryInterface: QueryInterface
): Promise<void> {
  await queryInterface.createTable('payment_attempts', {
    id: {
      type: DataTypes.INTEGER.UNSIGNED,
      autoIncrement: true,
      primaryKey: true,
      allowNull: false,
    },

    payment_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      references: {
        model: 'payments',
        key: 'id',
      },
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    },

    provider: {
      type: DataTypes.ENUM('khalti', 'stripe'),
      allowNull: false,
    },

    status: {
      type: DataTypes.ENUM('pending', 'completed', 'failed'),
      allowNull: false,
      defaultValue: 'pending',
    },

    pidx: {
      type: DataTypes.STRING(255),
      allowNull: true,
      unique: true,
    },

    stripe_session_id: {
      type: DataTypes.STRING(255),
      allowNull: true,
      unique: true,
    },

    transaction_id: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },

    payment_url: {
      type: DataTypes.STRING(1000),
      allowNull: true,
    },

    expires_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },

    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },

    updated_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
  });

  await queryInterface.addIndex(
    'payment_attempts',
    ['payment_id'],
    { name: 'payment_attempts_payment_id_idx' }
  );
}

export async function down(
  queryInterface: QueryInterface
): Promise<void> {
  await queryInterface.dropTable('payment_attempts');
}
