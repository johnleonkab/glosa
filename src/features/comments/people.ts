/** How an author's GitHub login is shown: apps lose their "[bot]" suffix, Claude gets its name. */
export function displayLogin(login: string): string {
  const name = login.replace(/\[bot\]$/, '');
  return name === 'claude' ? 'Claude' : name;
}
