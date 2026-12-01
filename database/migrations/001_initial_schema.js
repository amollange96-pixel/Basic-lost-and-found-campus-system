module.exports = {
    version: '001',
    name: 'initial_schema',
    async up(db) {
        const dialect = db.getDialect();

        if (dialect === 'sqlite') {
            await db.execRaw(`
                CREATE TABLE IF NOT EXISTS Student (
                    student_id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name TEXT NOT NULL,
                    email TEXT UNIQUE NOT NULL,
                    department TEXT NOT NULL,
                    year_of_study INTEGER NOT NULL
                );

                CREATE TABLE IF NOT EXISTS Location (
                    location_id INTEGER PRIMARY KEY AUTOINCREMENT,
                    location_name TEXT UNIQUE NOT NULL,
                    building TEXT NOT NULL,
                    floor INTEGER
                );

                CREATE TABLE IF NOT EXISTS Admin (
                    admin_id INTEGER PRIMARY KEY AUTOINCREMENT,
                    admin_name TEXT NOT NULL,
                    email TEXT UNIQUE NOT NULL,
                    password_hash TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS Item (
                    item_id INTEGER PRIMARY KEY AUTOINCREMENT,
                    title TEXT NOT NULL,
                    description TEXT,
                    category TEXT NOT NULL,
                    item_type TEXT CHECK(item_type IN ('LOST','FOUND')) NOT NULL,
                    item_status TEXT CHECK(item_status IN ('OPEN','CLAIMED','RETURNED','CLOSED')) DEFAULT 'OPEN',
                    report_date TEXT NOT NULL,
                    student_id INTEGER NOT NULL,
                    location_id INTEGER NOT NULL,
                    FOREIGN KEY (student_id) REFERENCES Student(student_id) ON UPDATE CASCADE ON DELETE CASCADE,
                    FOREIGN KEY (location_id) REFERENCES Location(location_id) ON UPDATE CASCADE ON DELETE RESTRICT
                );

                CREATE TABLE IF NOT EXISTS Claim (
                    claim_id INTEGER PRIMARY KEY AUTOINCREMENT,
                    item_id INTEGER NOT NULL,
                    student_id INTEGER NOT NULL,
                    claim_date TEXT NOT NULL,
                    claim_description TEXT NOT NULL,
                    claim_status TEXT CHECK(claim_status IN ('PENDING','APPROVED','REJECTED')) DEFAULT 'PENDING',
                    reviewed_by INTEGER NULL,
                    FOREIGN KEY (item_id) REFERENCES Item(item_id) ON UPDATE CASCADE ON DELETE CASCADE,
                    FOREIGN KEY (student_id) REFERENCES Student(student_id) ON UPDATE CASCADE ON DELETE CASCADE,
                    FOREIGN KEY (reviewed_by) REFERENCES Admin(admin_id) ON UPDATE CASCADE ON DELETE SET NULL
                );

                CREATE INDEX IF NOT EXISTS idx_item_category ON Item(category);
                CREATE INDEX IF NOT EXISTS idx_item_type ON Item(item_type);
                CREATE INDEX IF NOT EXISTS idx_item_status ON Item(item_status);
                CREATE INDEX IF NOT EXISTS idx_claim_status ON Claim(claim_status);
            `);
            return;
        }

        await db.execRaw(`
            CREATE TABLE IF NOT EXISTS Student (
                student_id INT PRIMARY KEY AUTO_INCREMENT,
                name VARCHAR(100) NOT NULL,
                email VARCHAR(100) UNIQUE NOT NULL,
                department VARCHAR(50) NOT NULL,
                year_of_study INT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS Location (
                location_id INT PRIMARY KEY AUTO_INCREMENT,
                location_name VARCHAR(100) UNIQUE NOT NULL,
                building VARCHAR(100) NOT NULL,
                floor INT
            );

            CREATE TABLE IF NOT EXISTS Admin (
                admin_id INT PRIMARY KEY AUTO_INCREMENT,
                admin_name VARCHAR(100) NOT NULL,
                email VARCHAR(100) UNIQUE NOT NULL,
                password_hash VARCHAR(255) NOT NULL
            );

            CREATE TABLE IF NOT EXISTS Item (
                item_id INT PRIMARY KEY AUTO_INCREMENT,
                title VARCHAR(100) NOT NULL,
                description TEXT,
                category VARCHAR(50) NOT NULL,
                item_type ENUM('LOST', 'FOUND') NOT NULL,
                item_status ENUM('OPEN', 'CLAIMED', 'RETURNED', 'CLOSED') DEFAULT 'OPEN',
                report_date DATE NOT NULL,
                student_id INT NOT NULL,
                location_id INT NOT NULL,
                FOREIGN KEY (student_id) REFERENCES Student(student_id) ON UPDATE CASCADE ON DELETE CASCADE,
                FOREIGN KEY (location_id) REFERENCES Location(location_id) ON UPDATE CASCADE ON DELETE RESTRICT
            );

            CREATE TABLE IF NOT EXISTS Claim (
                claim_id INT PRIMARY KEY AUTO_INCREMENT,
                item_id INT NOT NULL,
                student_id INT NOT NULL,
                claim_date DATE NOT NULL,
                claim_description TEXT NOT NULL,
                claim_status ENUM('PENDING', 'APPROVED', 'REJECTED') DEFAULT 'PENDING',
                reviewed_by INT NULL,
                FOREIGN KEY (item_id) REFERENCES Item(item_id) ON UPDATE CASCADE ON DELETE CASCADE,
                FOREIGN KEY (student_id) REFERENCES Student(student_id) ON UPDATE CASCADE ON DELETE CASCADE,
                FOREIGN KEY (reviewed_by) REFERENCES Admin(admin_id) ON UPDATE CASCADE ON DELETE SET NULL
            );
        `);

        const indexes = [
            ['Item', 'idx_item_category', 'category'],
            ['Item', 'idx_item_type', 'item_type'],
            ['Item', 'idx_item_status', 'item_status'],
            ['Claim', 'idx_claim_status', 'claim_status'],
        ];
        for (const [table, indexName, column] of indexes) {
            const [existing] = await db.query(
                `SELECT COUNT(*) AS cnt FROM information_schema.statistics
                 WHERE table_schema = DATABASE() AND table_name = ? AND index_name = ?`,
                [table, indexName]
            );
            if (!existing[0] || Number(existing[0].cnt) === 0) {
                await db.query(`CREATE INDEX ${indexName} ON ${table}(${column})`);
            }
        }
    },
    async down() {
        // Non-destructive by design: core tables are preserved to protect existing data.
    },
};
