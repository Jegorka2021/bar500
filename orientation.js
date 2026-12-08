export function isPhoneViewport({ coarse, width }) {
    return Boolean(coarse) && Number.isFinite(width) && width <= 1024;
}

export function isLandscape(width, height) {
    return Number.isFinite(width) && Number.isFinite(height) && width > height;
}
