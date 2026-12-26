import Policy from './base';
declare class PolicyFactory {
    static create(type?: any): Policy;
}
export default PolicyFactory;
