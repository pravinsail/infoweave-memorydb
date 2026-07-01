export function dot(a: number[], b: number[]): number {
	if (a.length !== b.length) throw new Error('Vector length mismatch');
	let s = 0;
	for (let i = 0; i < a.length; i++) s += a[i] * b[i];
	return s;
}

export function l2Norm(a: number[]): number {
	let s = 0;
	for (let i = 0; i < a.length; i++) s += a[i] * a[i];
	return Math.sqrt(s);
}

export function normalizeL2(a: number[]): number[] {
	const n = l2Norm(a);
	if (n === 0) return a.slice();
	return a.map((v) => v / n);
}

export function cosineSimilarity(a: number[], b: number[]): number {
	if (a.length !== b.length) throw new Error('Vector length mismatch');
	const denom = l2Norm(a) * l2Norm(b);
	if (denom === 0) return 0;
	return dot(a, b) / denom;
}


