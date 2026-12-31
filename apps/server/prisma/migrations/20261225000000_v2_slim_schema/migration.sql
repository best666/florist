-- CreateTable
CREATE TABLE `PlantDailyAdvice` (
    `id` VARCHAR(64) NOT NULL,
    `flowerId` VARCHAR(64) NOT NULL,
    `userId` VARCHAR(64) NOT NULL,
    `dateKey` VARCHAR(10) NOT NULL,
    `payload` JSON NOT NULL,
    `generatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `PlantDailyAdvice_flowerId_dateKey_key`(`flowerId`, `dateKey`),
    INDEX `PlantDailyAdvice_userId_dateKey_idx`(`userId`, `dateKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `DailyWeather` (
    `id` VARCHAR(64) NOT NULL,
    `cityName` VARCHAR(64) NOT NULL,
    `dateKey` VARCHAR(10) NOT NULL,
    `payload` JSON NOT NULL,
    `fetchedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `DailyWeather_cityName_dateKey_key`(`cityName`, `dateKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AlterTable User：加城市列
ALTER TABLE `User`
  ADD COLUMN `cityName` VARCHAR(64) NULL,
  ADD COLUMN `cityLat` DOUBLE NULL,
  ADD COLUMN `cityLng` DOUBLE NULL;

-- 删旧索引 User_loginType_updatedAt_idx（条件式，新旧库通吃）
SET @user_idx_exists := (
  SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'User' AND INDEX_NAME = 'User_loginType_updatedAt_idx'
);
SET @user_idx_sql := IF(@user_idx_exists > 0, 'DROP INDEX `User_loginType_updatedAt_idx` ON `User`', 'SELECT 1');
PREPARE user_idx_stmt FROM @user_idx_sql;
EXECUTE user_idx_stmt;
DEALLOCATE PREPARE user_idx_stmt;

-- 删旧索引 User_emailHash_key（条件式；旧库无此列时跳过）
SET @email_idx_exists := (
  SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'User' AND INDEX_NAME = 'User_emailHash_key'
);
SET @email_idx_sql := IF(@email_idx_exists > 0, 'DROP INDEX `User_emailHash_key` ON `User`', 'SELECT 1');
PREPARE email_idx_stmt FROM @email_idx_sql;
EXECUTE email_idx_stmt;
DEALLOCATE PREPARE email_idx_stmt;

-- AlterTable User：删登录方式与邮箱/加密列（条件式）
SET @user_drop_cols := (
  SELECT GROUP_CONCAT(CONCAT('DROP COLUMN `', COLUMN_NAME, '`') SEPARATOR ', ')
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'User'
    AND COLUMN_NAME IN (
      'phoneHash',
      'phoneMaskedCipher',
      'cityCipher',
      'profileSignature',
      'loginType',
      'emailHash',
      'emailMasked'
    )
);
SET @user_sql := IF(@user_drop_cols IS NULL, 'SELECT 1', CONCAT('ALTER TABLE `User` ', @user_drop_cols));
PREPARE user_stmt FROM @user_sql;
EXECUTE user_stmt;
DEALLOCATE PREPARE user_stmt;

-- AlterTable User：昵称与状态默认值只对新行生效
ALTER TABLE `User`
  MODIFY COLUMN `nickname` VARCHAR(80) NOT NULL DEFAULT '',
  MODIFY COLUMN `status` VARCHAR(32) NOT NULL DEFAULT 'normal';

-- AlterTable Flower：删自定义分类 / 价格 / 待清理列（条件式）
SET @flower_drop_cols := (
  SELECT GROUP_CONCAT(CONCAT('DROP COLUMN `', COLUMN_NAME, '`') SEPARATOR ', ')
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'Flower'
    AND COLUMN_NAME IN (
      'customCategoryId',
      'customPlacementId',
      'customCareDifficultyId',
      'customCareStatusId',
      'priceInCents',
      'pendingPurgeAt'
    )
);
SET @flower_sql := IF(@flower_drop_cols IS NULL, 'SELECT 1', CONCAT('ALTER TABLE `Flower` ', @flower_drop_cols));
PREPARE flower_stmt FROM @flower_sql;
EXECUTE flower_stmt;
DEALLOCATE PREPARE flower_stmt;

-- AlterTable Flower：nickname 回填后改必填；name / category / placement / careDifficulty 改可空
UPDATE `Flower`
SET `nickname` = COALESCE(NULLIF(`nickname`, ''), `name`, '')
WHERE `nickname` IS NULL OR `nickname` = '';

ALTER TABLE `Flower`
  MODIFY COLUMN `nickname` VARCHAR(80) NOT NULL,
  MODIFY COLUMN `name` VARCHAR(80) NULL,
  MODIFY COLUMN `category` VARCHAR(32) NULL,
  MODIFY COLUMN `placement` VARCHAR(32) NULL,
  MODIFY COLUMN `careDifficulty` VARCHAR(32) NULL,
  MODIFY COLUMN `careStatus` VARCHAR(32) NOT NULL DEFAULT 'normal';

-- AlterTable CareRecord：cooldownMinutes 默认值只对新行生效
ALTER TABLE `CareRecord`
  MODIFY COLUMN `cooldownMinutes` INT NOT NULL DEFAULT 0;

-- DropTable（子表在前）
DROP TABLE IF EXISTS `FeedbackImage`;
DROP TABLE IF EXISTS `FeedbackVote`;
DROP TABLE IF EXISTS `FeedbackComment`;
DROP TABLE IF EXISTS `Feedback`;
DROP TABLE IF EXISTS `Member`;
DROP TABLE IF EXISTS `TaxonomyItem`;
DROP TABLE IF EXISTS `RecordUndoLog`;
DROP TABLE IF EXISTS `AiDailyQuota`;
DROP TABLE IF EXISTS `ProxyRequestLog`;
DROP TABLE IF EXISTS `AppConfig`;
DROP TABLE IF EXISTS `ReminderPushLog`;
DROP TABLE IF EXISTS `ReminderConfig`;

-- AddForeignKey
ALTER TABLE `PlantDailyAdvice` ADD CONSTRAINT `PlantDailyAdvice_flowerId_fkey` FOREIGN KEY (`flowerId`) REFERENCES `Flower`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
