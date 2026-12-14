import "./OverlayMotion.scss";
import { OverlayProps } from "react-bootstrap/Overlay";

export const OVERLAY_MOTION_CLASS_NAME = "overlay-motion";

const TOP_LEFT_POSITIONING = { name: "computeStyles", options: { gpuAcceleration: false } };
const ARROW_CLEAR_OF_ROUNDED_CORNERS = { name: "arrow", options: { padding: 12 } };

export function withOverlayPositioning(popperConfig: OverlayProps["popperConfig"] = {}): OverlayProps["popperConfig"] {
    return {
        ...popperConfig,
        modifiers: [TOP_LEFT_POSITIONING, ARROW_CLEAR_OF_ROUNDED_CORNERS, ...(popperConfig.modifiers ?? [])],
    };
}
