module.exports = {
    testEnvironment: 'node',
    testMatch: ['**/tests/**/*.test.js'],
    collectCoverageFrom: [
        'backend/**/*.js',
        '!backend/server.js',
    ],
    coverageDirectory: 'coverage',
    verbose: true,
};
