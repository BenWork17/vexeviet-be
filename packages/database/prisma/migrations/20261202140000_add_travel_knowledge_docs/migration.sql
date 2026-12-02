-- CreateTable
CREATE TABLE `travel_knowledge_docs` (
    `id` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(120) NOT NULL,
    `city` VARCHAR(80) NOT NULL,
    `category` VARCHAR(40) NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `content` TEXT NOT NULL,
    `tags` JSON NULL,
    `metadata` JSON NULL,
    `contentHash` VARCHAR(64) NOT NULL,
    `embeddingModel` VARCHAR(80) NULL,
    `embedding` JSON NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `travel_knowledge_docs_slug_key`(`slug`),
    INDEX `travel_knowledge_docs_city_isActive_idx`(`city`, `isActive`),
    INDEX `travel_knowledge_docs_category_isActive_idx`(`category`, `isActive`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
