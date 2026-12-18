-- CreateTable
CREATE TABLE `Carga` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `nombreArchivo` VARCHAR(255) NOT NULL,
    `base` VARCHAR(191) NULL,
    `totalRegistros` INTEGER NOT NULL,
    `creados` INTEGER NOT NULL DEFAULT 0,
    `omitidos` INTEGER NOT NULL DEFAULT 0,
    `duplicados` INTEGER NOT NULL DEFAULT 0,
    `errores` INTEGER NOT NULL DEFAULT 0,
    `fechaCarga` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Empresa` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `nit` VARCHAR(191) NOT NULL,
    `razonSocial` VARCHAR(255) NOT NULL,
    `direccion` VARCHAR(255) NULL,
    `barrio` VARCHAR(191) NULL,
    `localidad` VARCHAR(191) NULL,
    `celular1` VARCHAR(191) NULL,
    `celular2` VARCHAR(191) NULL,
    `celular3` VARCHAR(191) NULL,
    `telefono` VARCHAR(191) NULL,
    `email` VARCHAR(191) NULL,
    `codigoCiiu` VARCHAR(191) NULL,
    `baseDatos` VARCHAR(191) NULL,
    `representanteLegal` VARCHAR(255) NULL,
    `trabajadores` INTEGER NULL,
    `asesorId` INTEGER NULL,
    `estado` VARCHAR(191) NOT NULL DEFAULT 'PENDIENTE',
    `bitrixId` VARCHAR(191) NULL,
    `errorBitrix` TEXT NULL,
    `intentosBitrix` INTEGER NOT NULL DEFAULT 0,
    `fechaBitrix` DATETIME(3) NULL,
    `fechaCarga` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `Empresa_nit_key`(`nit`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Asesor` (
    `id` INTEGER NOT NULL,
    `nombre` VARCHAR(191) NOT NULL,
    `bitrixResponsableId` INTEGER NULL,
    `activo` BOOLEAN NOT NULL DEFAULT true,
    `fechaCreacion` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Empresa` ADD CONSTRAINT `Empresa_asesorId_fkey` FOREIGN KEY (`asesorId`) REFERENCES `Asesor`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
