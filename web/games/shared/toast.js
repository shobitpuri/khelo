export function createToast(el, wording = text => text) {
  let timer = 0;
  return function toast(text) {
    el.textContent = wording(text);
    el.classList.add('show');
    clearTimeout(timer);
    timer = setTimeout(() => el.classList.remove('show'), 2600);
  };
}
