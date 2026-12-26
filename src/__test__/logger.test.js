const fs = require('fs');
const os = require('os');
const path = require('path');
const log4js = require('log4js');
const Cache = require('../index');

describe('File logging', () => {
    const start = process.cwd();
    let folder;

    beforeEach(() => {
        folder = fs.mkdtempSync(path.join(os.tmpdir(), 'encache-'));
        process.chdir(folder);
    });

    afterEach(async () => {
        await new Promise((done) => log4js.shutdown(done));
        process.chdir(start);
        fs.rmSync(folder, { recursive: true, force: true });
    });

    test('creating and using a cache writes nothing to disk', () => {
        const store = new Cache();
        store.put('a', 1);
        store.get('a');
        store.logger.configureFLL('off');
        expect(fs.readdirSync(folder)).toEqual([]);
    });

    test('configureFLL turns on logs/app.log', async () => {
        const store = new Cache();
        store.logger.configureFLL('info');
        store.show();
        await new Promise((done) => log4js.shutdown(done));
        expect(fs.readFileSync(path.join('logs', 'app.log'), 'utf8')).toContain('memory usage');
    });
});
