import {
  DataTypes,
  Model,
  type InferAttributes,
  type InferCreationAttributes,
  type CreationOptional,
} from 'sequelize';

import { sequelize } from '../config/database.js';
import type { PaymentProvider, PaymentStatus } from './Payment.js';

class PaymentAttempt extends Model<
  InferAttributes<PaymentAttempt>,
  InferCreationAttributes<PaymentAttempt>
> {
  declare id: CreationOptional<number>;
  declare paymentId: number;
  declare provider: PaymentProvider;
  declare status: CreationOptional<PaymentStatus>;
  declare pidx: CreationOptional<string | null>;
  declare stripeSessionId: CreationOptional<string | null>;
  declare transactionId: CreationOptional<string | null>;
  declare paymentUrl: CreationOptional<string | null>;
  declare expiresAt: CreationOptional<Date | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

PaymentAttempt.init(
  {
    id: {
      type: DataTypes.INTEGER.UNSIGNED,
      autoIncrement: true,
      primaryKey: true,
    },

    paymentId: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      field: 'payment_id',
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

    stripeSessionId: {
      type: DataTypes.STRING(255),
      allowNull: true,
      unique: true,
      field: 'stripe_session_id',
    },

    transactionId: {
      type: DataTypes.STRING(255),
      allowNull: true,
      field: 'transaction_id',
    },

    paymentUrl: {
      type: DataTypes.STRING(1000),
      allowNull: true,
      field: 'payment_url',
    },

    expiresAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'expires_at',
    },

    createdAt: {
      type: DataTypes.DATE,
      field: 'created_at',
    },

    updatedAt: {
      type: DataTypes.DATE,
      field: 'updated_at',
    },
  },
  {
    sequelize,
    tableName: 'payment_attempts',
    timestamps: true,
    underscored: true,
  }
);

export default PaymentAttempt;
