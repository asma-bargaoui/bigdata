-- Layer 1: the shop's operational database (source of truth).
-- events keeps the Kaggle REES46 columns and the raw timestamp format
-- "2019-11-01 00:00:02 UTC"; Sqoop cleans the format later, not MySQL.

CREATE DATABASE IF NOT EXISTS ecommerce CHARACTER SET utf8mb4;
USE ecommerce;

CREATE TABLE IF NOT EXISTS events (
    id            BIGINT        NOT NULL AUTO_INCREMENT,  -- Sqoop --split-by and incremental key
    event_time    VARCHAR(30)   NOT NULL,                 -- raw "yyyy-MM-dd HH:mm:ss UTC"
    event_type    VARCHAR(20)   NOT NULL,                 -- view / cart / purchase
    product_id    BIGINT,
    category_id   BIGINT,
    category_code VARCHAR(100),                           -- often empty in the dataset
    brand         VARCHAR(50),                            -- often empty in the dataset
    price         DECIMAL(10,2),
    user_id       BIGINT,
    user_session  VARCHAR(50),
    PRIMARY KEY (id),
    INDEX idx_events_user_session (user_session),
    INDEX idx_events_user_id (user_id),
    INDEX idx_events_type (event_type)
) ENGINE=InnoDB;

-- Shop catalogue (seeded with 40 products by the backend on first start).
CREATE TABLE IF NOT EXISTS products (
    product_id    BIGINT        NOT NULL,
    category_id   BIGINT,
    category_code VARCHAR(100),
    brand         VARCHAR(50),
    price         DECIMAL(10,2),
    name          VARCHAR(150)  NOT NULL,
    image_url     VARCHAR(500),
    PRIMARY KEY (product_id)
) ENGINE=InnoDB;

-- Filled at the end of the batch path by `sqoop export` (Spark K-Means on RFM).
CREATE TABLE IF NOT EXISTS user_segments (
    user_id       BIGINT        NOT NULL,
    recency_days  INT,
    frequency     INT,
    monetary      DECIMAL(12,2),
    cluster_id    INT,
    segment       VARCHAR(30),
    PRIMARY KEY (user_id)
) ENGINE=InnoDB;

-- Account used by Sqoop from the Cloudera VM. mysql_native_password because the
-- VM's MySQL Connector/J 5.1 does not support MySQL 8's caching_sha2_password.
CREATE USER IF NOT EXISTS 'sqoop'@'%' IDENTIFIED WITH mysql_native_password BY 'sqoop';
GRANT SELECT ON ecommerce.events TO 'sqoop'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON ecommerce.user_segments TO 'sqoop'@'%';
FLUSH PRIVILEGES;
