/// <reference types="vite/client" />

declare namespace MatterJS {
  type BodyType = {
    id: number;
    label: string;
    position: { x: number; y: number };
    velocity: { x: number; y: number };
    force: { x: number; y: number };
    angle: number;
    angularVelocity: number;
    torque: number;
    friction: number;
    frictionStatic: number;
    frictionAir: number;
  };
  type ConstraintType = {
    id: number;
    label?: string;
  };
}
