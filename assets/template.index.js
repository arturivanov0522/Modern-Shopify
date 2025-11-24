const winWidth = window.innerWidth || document.documentElement.clientWidth || document.body.clientWidth;
if (document.querySelector('.hp-section--image-with-text .js-auto-height') && winWidth >= 768) {
	new ResponsiveAutoHeight(document.querySelectorAll('.hp-section--image-with-text .js-auto-height'));
}