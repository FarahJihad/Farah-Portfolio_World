import { CanvasTexture, SRGBColorSpace } from "three";
import { ease } from "./scenery.js";

const palette = {
    navy: "#172d49",
    text: "#253f5d",
    muted: "#4e6781",
    rule: "#dae4ee",
    accent: "#345f88",
    completed: "#3c7170",
    current: "#e5eff9"
};

// Official artwork from https://www.uj.edu.sa/themes/uoj_theme/media/main-logo.svg.
const universityLogo = new URL("./university-of-jeddah.svg", import.meta.url);

export function makeAcademicScreen(years, onUpdate) {
    const canvas = document.createElement("canvas");
    canvas.width = 1440;
    canvas.height = 788;
    const ctx = canvas.getContext("2d");
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
    const current = years.findIndex(year => year.active);
    let lastFrame = "";
    const logo = new Image();
    logo.src = universityLogo.href;
    logo.decode().then(() => {
        lastFrame = "";
        onUpdate();
    }, () => {});

    const desktop = { first: 316, step: 91, edge: 69, rail: 123, text: 176, status: 1313, font: 47, stateFont: 43 };
    const mobile = { first: 296, step: 96, edge: 49, rail: 110, text: 178, status: 1353, font: 57, stateFont: 52 };

    function text(content, x, y, size, color, weight = 500, { align = "left", tracking = 0 } = {}) {
        ctx.font = `${weight} ${size}px "DM Sans", sans-serif`;
        ctx.fillStyle = color;
        ctx.textAlign = align;
        ctx.textBaseline = "middle";
        ctx.letterSpacing = `${tracking}px`;
        ctx.fillText(content, x, y);
    }

    function line(points, color, width) {
        ctx.lineWidth = width;
        ctx.strokeStyle = color;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(...points[0]);
        for (const point of points.slice(1)) ctx.lineTo(...point);
        ctx.stroke();
    }

    function dot(x, y, radius, fill, border) {
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fillStyle = fill;
        ctx.fill();
        if (border) {
            ctx.strokeStyle = border;
            ctx.lineWidth = 3;
            ctx.stroke();
        }
    }

    function masthead(compact) {
        ctx.fillStyle = "#eaf1f8";
        ctx.fillRect(0, 0, 1440, 88);
        ctx.fillStyle = palette.rule;
        ctx.fillRect(0, 87, 1440, 2);
        const iconX = compact ? 59 : 75;
        if (logo.complete && logo.naturalWidth) {
            // Use the emblem above the baked-in wordmark. The monitor already sets its own university name.
            const emblemHeight = logo.naturalHeight * 133 / 194.229;
            const height = 44;
            const width = height * logo.naturalWidth / emblemHeight;
            ctx.drawImage(logo, 0, 0, logo.naturalWidth, emblemHeight, iconX, 22, width, height);
        }
        text("University of Jeddah", iconX + 79, 44, compact ? 38 : 31, palette.navy, 650);
        if (!compact) text("Software Engineering", 1365, 44, 27, palette.muted, 550, { align: "right" });
    }

    function summary(progress, compact) {
        const left = compact ? 56 : 72;
        const right = compact ? 1354 : 1365;
        const y = compact ? 149 : 147;
        text("Academic journey", left, y, compact ? 64 : 70, palette.navy, 650, { tracking: -2.3 });
        text(`Year ${current + 1} of ${years.length}`, right, y - 8, compact ? 38 : 34, palette.text, 650, { align: "right" });
        if (!compact) text("Degree progress", left + 2, 198, 30, palette.muted);
        const tickWidth = compact ? 40 : 48;
        const gap = 9;
        for (const [index, year] of years.entries()) {
            const x = right - tickWidth - (years.length - 1 - index) * (tickWidth + gap);
            const barY = y + 25;
            line([[x, barY], [x + tickWidth, barY]], "#dce6ef", 5);
            const reveal = ease(progress, .06 + index * .07, .31 + index * .07);
            if (reveal > .01 && (year.active || year.status === "Completed")) {
                line([[x, barY], [x + tickWidth * reveal * (year.active ? .65 : 1), barY]],
                    year.active ? palette.accent : palette.completed, 5);
            }
        }
    }

    function icon(x, y, year, progress, index) {
        if (year.status === "Completed") {
            dot(x, y, 20, "#e2efed", "#afcfcb");
            const check = ease(progress, .185 + index * .145, .365 + index * .145);
            if (check <= 0) return;
            const start = Math.min(1, check / .43);
            const end = Math.max(0, (check - .43) / .57);
            const points = [[x - 9, y], [x - 9 + 6 * start, y + 6 * start]];
            if (end > 0) points.push([x - 3 + 13 * end, y + 6 - 15 * end]);
            line(points, palette.completed, 4.1);
        } else if (year.active) {
            dot(x, y, 19, "#f5f9fc", "#b5cce0");
            const sweep = ease(progress, .27, .70);
            if (sweep > 0) {
                ctx.beginPath();
                ctx.arc(x, y, 19, -Math.PI / 2, -Math.PI / 2 + 1.5 * Math.PI * sweep);
                ctx.lineWidth = 3.5;
                ctx.strokeStyle = palette.accent;
                ctx.stroke();
            }
            line([[x, y - 8], [x, y], [x + 6, y + 3]], palette.accent, 2.7);
        } else {
            dot(x, y, 11, "#f8fbfd", "#94a9be");
        }
    }

    function timeline(progress, compact) {
        const grid = compact ? mobile : desktop;
        const { first, step, edge, rail, text: label, status, font, stateFont } = grid;
        const right = compact ? 1391 : 1372;
        const header = first - step / 2 - 23;
        text("Year", label, header, compact ? 33 : 29, palette.muted, 650);
        text("Status", status, header, compact ? 33 : 29, palette.muted, 650, { align: "right" });
        ctx.fillStyle = palette.rule;
        ctx.fillRect(edge, first - step / 2, right - edge, 2);
        for (const [index, year] of years.entries()) {
            const y = first + index * step;
            if (year.active) {
                ctx.fillStyle = palette.current;
                ctx.fillRect(edge, y - step * .5, right - edge, step);
                ctx.fillStyle = palette.accent;
                ctx.fillRect(edge, y - step * .5, 5, step);
            }
            ctx.fillStyle = palette.rule;
            ctx.fillRect(edge, y + step * .5, right - edge, 1.6);
        }
        const last = first + (years.length - 1) * step;
        line([[rail, first], [rail, last]], "#b8c8d8", 2.5);
        const visited = ease(progress, .10, .66);
        line([[rail, first], [rail, first + step * current * visited]], "#739aaf", 3.2);
        for (const [index, year] of years.entries()) {
            const appear = ease(progress, .015 + index * .085, .14 + index * .085);
            const y = first + index * step + 4 * (1 - appear);
            ctx.globalAlpha = .62 + .38 * appear;
            icon(rail, y, year, progress, index);
            text(year.name, label, y, font, palette.navy, year.active ? 700 : 550, { tracking: -.7 });
            const color = year.active ? palette.navy : year.status === "Completed" ? palette.completed : palette.muted;
            text(year.status, status, y, stateFont, color, year.active ? 680 : 520, { align: "right", tracking: -.4 });
        }
        ctx.globalAlpha = 1;
    }

    function draw(progress, compact = false) {
        const sample = `${Number(compact)}/${Math.round(progress * 160)}`;
        if (sample === lastFrame) return;
        lastFrame = sample;
        ctx.fillStyle = "#f9fbfd";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        masthead(compact);
        summary(progress, compact);
        timeline(progress, compact);
        const sheen = ctx.createLinearGradient(0, 0, 1440, 788);
        sheen.addColorStop(0, "rgba(223, 239, 255, .034)");
        sheen.addColorStop(.46, "rgba(223, 239, 255, 0)");
        sheen.addColorStop(1, "rgba(87, 125, 163, .033)");
        ctx.fillStyle = sheen;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        texture.needsUpdate = true;
    }

    draw(0);
    return { texture, draw, refresh() { lastFrame = ""; } };
}
