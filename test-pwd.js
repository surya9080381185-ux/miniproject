const mysql = require('mysql2/promise');

const passwordsToTest = [
    '',
    'root',
    'password',
    'admin',
    '1234',
    '12345',
    '123456',
    'mysql'
];

async function testPasswords() {
    console.log("Testing common MySQL root passwords...");
    for (const pwd of passwordsToTest) {
        try {
            const connection = await mysql.createConnection({
                host: 'localhost',
                user: 'root',
                password: pwd
            });
            console.log(`SUCCESS! The password is: "${pwd}"`);
            await connection.end();
            process.exit(0);
        } catch (err) {
            // Ignore error, try next
        }
    }
    console.log("None of the common passwords worked.");
    process.exit(1);
}

testPasswords();
