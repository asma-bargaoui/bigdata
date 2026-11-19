CREATE DATABASE IF NOT EXISTS ecommerce CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
USE ecommerce;

CREATE TABLE IF NOT EXISTS events (
    id BIGINT NOT NULL AUTO_INCREMENT,
    event_time VARCHAR(30) NOT NULL,
    event_type VARCHAR(20) NOT NULL,
    product_id BIGINT,
    category_id BIGINT,
    category_code VARCHAR(100),
    brand VARCHAR(50),
    price DECIMAL(10,2),
    user_id BIGINT,
    user_session VARCHAR(50),
    PRIMARY KEY (id),
    INDEX idx_events_user_session (user_session),
    INDEX idx_events_user_id (user_id),
    INDEX idx_events_type (event_type)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS products (
    product_id BIGINT NOT NULL,
    category_id BIGINT,
    category_code VARCHAR(100),
    brand VARCHAR(50),
    price DECIMAL(10,2),
    name VARCHAR(150) NOT NULL,
    image_url VARCHAR(500),
    PRIMARY KEY (product_id)
) ENGINE=InnoDB;
