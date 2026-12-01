const STUDENTS = [
    [1, 'Aarav Sharma', 'aarav.sharma@campus.edu', 'Computer Science', 2],
    [2, 'Diya Patel', 'diya.patel@campus.edu', 'Information Technology', 3],
    [3, 'Rohan Verma', 'rohan.verma@campus.edu', 'Mechanical Engineering', 1],
    [4, 'Ananya Iyer', 'ananya.iyer@campus.edu', 'Electronics & Comm.', 4],
    [5, 'Kabir Mehta', 'kabir.mehta@campus.edu', 'Computer Science', 3],
    [6, 'Sneha Kulkarni', 'sneha.k@campus.edu', 'Civil Engineering', 2],
    [7, 'Vikram Rao', 'vikram.rao@campus.edu', 'Electrical Engineering', 4],
    [8, 'Pooja Nair', 'pooja.nair@campus.edu', 'Information Technology', 1],
    [9, 'Aditya Joshi', 'aditya.joshi@campus.edu', 'Computer Science', 2],
    [10, 'Ishita Sen', 'ishita.sen@campus.edu', 'Biotechnology', 3],
    [11, 'Manish Gupta', 'manish.g@campus.edu', 'Mechanical Engineering', 2],
    [12, 'Tanvi Deshmukh', 'tanvi.d@campus.edu', 'Computer Science', 4],
    [13, 'Karan Malhotra', 'karan.m@campus.edu', 'Electronics & Comm.', 1],
    [14, 'Rhea Chawla', 'rhea.c@campus.edu', 'Electrical Engineering', 3],
    [15, 'Siddharth Jain', 'siddharth.j@campus.edu', 'Civil Engineering', 4],
];

const LOCATIONS = [
    [1, 'Central Library Reading Hall', 'Dr. APJ Abdul Kalam Block', 2],
    [2, 'Advanced Computing Lab 3', 'Computer Center', 1],
    [3, 'Campus Cafeteria & Food Court', 'Student Amenities Block', 0],
    [4, 'Main Sports Complex & Gymnasium', 'Sports Pavilion', 0],
    [5, 'Auditorium Hall A', 'Administrative Block', 1],
    [6, 'Mechanical Workshop Bay 2', 'Engineering Block B', 0],
];

const ADMINS = [
    [1, 'Prof. Ramesh Kulkarni', 'admin.lostfound@campus.edu', 'admin_hash_secure_991'],
    [2, 'Dr. Sunita Deshpande', 'security.head@campus.edu', 'admin_hash_secure_992'],
    [3, 'Mr. Rajesh Shinde', 'studentaffairs@campus.edu', 'admin_hash_secure_993'],
];

const ITEMS = [
    [1, 'Boat Rockerz 450 Black Headphones', 'Matte black over-ear bluetooth headphones left on desk 14', 'Electronics', 'LOST', 'OPEN', '2026-10-01', 1, 1],
    [2, 'Blue Fastrack Water Bottle', 'Steel insulated blue 750ml bottle with sticker of NASA', 'Personal Accessories', 'FOUND', 'OPEN', '2026-10-02', 2, 2],
    [3, 'Student Smart ID Card - Aarav Sharma', 'College RFID campus card with CS roll no. 2024CS042', 'Cards & IDs', 'LOST', 'CLAIMED', '2026-10-03', 1, 3],
    [4, 'Black Leather Tommy Hilfiger Wallet', 'Contains college bus pass, driver license, and 300 cash', 'Bags & Wallets', 'LOST', 'OPEN', '2026-10-04', 3, 3],
    [5, 'Casio FX-991CW Scientific Calculator', 'ClassWiz black scientific calculator with name tag inside lid', 'Electronics', 'FOUND', 'CLAIMED', '2026-10-05', 4, 1],
    [6, 'Engineering Mathematics III Textbook', 'Author B.S. Grewal 44th Edition, green cover with sticky notes', 'Books & Stationery', 'LOST', 'OPEN', '2026-10-06', 5, 1],
    [7, 'Set of 3 Bike & Hostel Keys', 'Brass keys with a metallic Marvel Iron Man keychain', 'Keys', 'FOUND', 'RETURNED', '2026-10-07', 6, 4],
    [8, 'Logitech M331 Wireless Mouse', 'Silent black wireless mouse with USB dongle inside battery slot', 'Electronics', 'LOST', 'OPEN', '2026-10-08', 7, 2],
    [9, 'Wildcraft Black & Orange College Backpack', 'Rain cover in bottom zip, contains spiral notebooks', 'Bags & Wallets', 'FOUND', 'OPEN', '2026-10-09', 8, 5],
    [10, 'Apple AirPods Pro 2nd Gen Case', 'White charging case with engraving "AJ" and silicon clip', 'Electronics', 'LOST', 'CLAIMED', '2026-10-10', 9, 3],
    [11, 'Spectacles in Ray-Ban Hard Case', 'Rectangular black frame eyeglasses in dark brown leather case', 'Personal Accessories', 'FOUND', 'OPEN', '2026-10-11', 10, 1],
    [12, 'SanDisk Ultra Dual 64GB USB Drive', 'Silver metallic OTG flash drive with red string lanyard', 'Electronics', 'FOUND', 'CLAIMED', '2026-10-12', 2, 2],
    [13, 'Titan Neo Analog Men Watch', 'Silver stainless steel strap, blue dial, minor scratch on glass', 'Personal Accessories', 'LOST', 'OPEN', '2026-10-13', 11, 4],
    [14, 'College Sports Jersey - No. 07', 'Blue dry-fit basketball jersey, XL size', 'Clothing', 'FOUND', 'OPEN', '2026-10-14', 12, 4],
    [15, 'Database System Concepts Textbook', 'Silberschatz Korth 7th edition, yellow paperback cover', 'Books & Stationery', 'LOST', 'OPEN', '2026-10-15', 1, 1],
    [16, 'OnePlus SuperVOOC 65W White Charger', 'Type-C red cable and white fast adapter block', 'Electronics', 'FOUND', 'RETURNED', '2026-10-16', 13, 2],
    [17, 'SBI Global RuPay Debit Card', 'Card ending in 4108 under name R Verma', 'Cards & IDs', 'FOUND', 'OPEN', '2026-10-17', 14, 3],
    [18, 'Steel Car Key - Hyundai', 'Smart flip key with remote lock buttons and black lanyard', 'Keys', 'LOST', 'OPEN', '2026-10-18', 15, 5],
    [19, 'Dell 65W Barrel Pin Laptop Charger', 'Original Dell black AC adapter brick with thick cord', 'Electronics', 'LOST', 'OPEN', '2026-10-19', 5, 2],
    [20, 'Brown Leather Ladies Handbag', 'Zipped shoulder bag found near back row seats', 'Bags & Wallets', 'FOUND', 'OPEN', '2026-10-20', 6, 5],
    [21, 'Black Umbrella with Automatic Button', 'Foldable 3-fold windproof umbrella with wooden curve handle', 'Personal Accessories', 'LOST', 'OPEN', '2026-10-21', 4, 3],
    [22, 'Lab Coat with BioTech Logo', 'White cotton laboratory apron size 38 with pen in front pocket', 'Clothing', 'FOUND', 'OPEN', '2026-10-22', 10, 6],
];

const CLAIMS = [
    [1, 2, 8, '2026-10-03', 'This is my blue Fastrack steel bottle, had it in Lab 3 during Python practical.', 'PENDING', null],
    [2, 3, 1, '2026-10-04', 'My lost ID card has my roll number 2024CS042 and my photo on it.', 'APPROVED', 1],
    [3, 5, 3, '2026-10-06', 'My Casio calculator has my initials "RV" scratched on the inside battery flap.', 'APPROVED', 1],
    [4, 5, 11, '2026-10-07', 'I also lost a Casio 991CW calculator in the library yesterday.', 'REJECTED', 1],
    [5, 7, 6, '2026-10-08', 'Keys belong to my room 204 in Hostel B plus my Honda Activa key.', 'APPROVED', 2],
    [6, 9, 7, '2026-10-10', 'Backpack contains my Electrical Machines handwritten notes on page 1-40.', 'PENDING', null],
    [7, 10, 9, '2026-10-11', 'AirPods case has laser engraving "AJ" which matches my initials Aditya Joshi.', 'APPROVED', 1],
    [8, 11, 4, '2026-10-12', 'The Ray-Ban spectacles have power -1.5 on left and -1.75 on right eye.', 'PENDING', null],
    [9, 12, 1, '2026-10-13', 'The OTG flash drive has folder named "DBMS_Project_Code" and Aarav resume.', 'APPROVED', 3],
    [10, 14, 15, '2026-10-15', 'I wore jersey no. 7 during the inter-department basketball tournament.', 'PENDING', null],
    [11, 16, 5, '2026-10-17', 'My OnePlus red cable charger has white tape near the Type-C head.', 'APPROVED', 2],
    [12, 17, 3, '2026-10-18', 'The SBI debit card belongs to me, Rohan Verma, matches my bank registration.', 'PENDING', null],
];

module.exports = {
    version: '003',
    name: 'seed_baseline_data',
    async up(db) {
        const [studentRows] = await db.query('SELECT COUNT(*) AS cnt FROM Student');
        if (Number(studentRows[0].cnt) > 0) {
            return;
        }

        const conn = await db.getConnection();
        try {
            await conn.beginTransaction();
            for (const s of STUDENTS) {
                await conn.query(
                    'INSERT INTO Student (student_id, name, email, department, year_of_study) VALUES (?, ?, ?, ?, ?)',
                    s
                );
            }
            for (const l of LOCATIONS) {
                await conn.query(
                    'INSERT INTO Location (location_id, location_name, building, floor) VALUES (?, ?, ?, ?)',
                    l
                );
            }
            for (const a of ADMINS) {
                await conn.query(
                    'INSERT INTO Admin (admin_id, admin_name, email, password_hash) VALUES (?, ?, ?, ?)',
                    a
                );
            }
            for (const i of ITEMS) {
                await conn.query(
                    'INSERT INTO Item (item_id, title, description, category, item_type, item_status, report_date, student_id, location_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
                    i
                );
            }
            for (const c of CLAIMS) {
                await conn.query(
                    'INSERT INTO Claim (claim_id, item_id, student_id, claim_date, claim_description, claim_status, reviewed_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
                    c
                );
            }
            await conn.commit();
        } catch (err) {
            await conn.rollback();
            throw err;
        } finally {
            conn.release();
        }
    },
    async down() {
        // Seed data is preserved on rollback unless explicitly purged.
    },
};
