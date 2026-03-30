"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.bulkInsert("departments", [
      {
        name: "Cardiology",
        description: "Heart department",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        name: "Radiology",
        description: "Imaging department",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.bulkDelete("departments", null, {});
  },
};