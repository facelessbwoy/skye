export function useApp(..._a: any[]): any { return { stdout: process.stdout, stderr: process.stderr, stdin: process.stdin, exit: () => {} }; }

export default (..._a: any[]) => ({ exit: () => {} });
