CREATE TABLE IF NOT EXISTS mail_domains (
    domain VARCHAR(255) CHARACTER SET ascii COLLATE ascii_general_ci NOT NULL,
    active TINYINT UNSIGNED NOT NULL DEFAULT 1,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (domain)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS mail_users (
    email VARCHAR(320) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    domain VARCHAR(255) CHARACTER SET ascii COLLATE ascii_general_ci NOT NULL,
    local_part VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    password VARCHAR(255) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    maildir VARCHAR(512) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    active TINYINT UNSIGNED NOT NULL DEFAULT 1,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (email),
    UNIQUE KEY mail_users_domain_local_part_key (domain, local_part),
    KEY mail_users_active_domain_idx (active, domain),
    CONSTRAINT mail_users_domain_fkey FOREIGN KEY (domain) REFERENCES mail_domains (domain)
) ENGINE=InnoDB;
