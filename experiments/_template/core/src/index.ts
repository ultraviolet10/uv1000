/**
 * @exp-template/core - the publishable surface of an experiment.
 *
 * Replace this with the experiment's real entry. The package shape (exports,
 * publishConfig, tsdown build) is the part to keep: in-repo consumers resolve
 * this raw `./src/index.ts`; the npm tarball ships `./dist` via publishConfig.
 */

export interface Greeting {
  message: string;
}

export function greet(name: string): Greeting {
  return { message: `hello, ${name}` };
}
