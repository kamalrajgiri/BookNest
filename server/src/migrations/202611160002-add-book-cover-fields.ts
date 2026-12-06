
import { DataTypes, type QueryInterface } from 'sequelize';

export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.addColumn('books', 'cover_image_url', {
    type: DataTypes.STRING(2048),
    allowNull: true,
  });

  await queryInterface.addColumn('books', 'cover_image_public_id', {
    type: DataTypes.STRING(255),
    allowNull: true,
  });
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.removeColumn('books', 'cover_image_public_id');
  await queryInterface.removeColumn('books', 'cover_image_url');
}
