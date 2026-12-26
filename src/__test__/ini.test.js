const Cache = require('../index');
 
describe('Cache Initialization', () => {
        let store
        beforeEach(() => {
            store = new Cache();
        });

        test('import validation', () => {
            expect(store).toBeDefined();
        });
        test('initializing memory module for cache', () => {
            expect(store.memory).toBeDefined();
        });
        test('initializing monitor module for cache', () => {
            expect(store.monitor).toBeDefined();
        });
        test('initializing policy module for cache', () => {
            expect(store.policy.type()).toBe('FIFO');
        });
        test('setting up the policy module', () => {
            store.setPolicy('FIFO');
            expect(store.policy.type()).toBe('FIFO');
        });
        test('ensure that ttl can be set with any policy', () => {
            store.setPolicy('FIFO');
            store.setTTL(1000);
            expect(store.memory.getTTL()).toBe(1000);
        });
        test('ensure that ttl is set to the desired value', () => {
            store.setPolicy('TTL');
            store.setTTL(1000);
            expect(store.memory.getTTL()).toBe(1000);
        });




        

        
    });

    




