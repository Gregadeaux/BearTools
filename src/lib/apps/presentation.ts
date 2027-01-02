export const filters = ["All apps", "Build", "Research", "Calculate"] as const;
export type Filter = (typeof filters)[number];
type Illustration = {
  category: Exclude<Filter, "All apps">;
  image: string;
  color: string;
  summary: string;
};

export const cards: Partial<Record<string, Illustration>> = {
  bearsim: {
    category: "Build", image: "BearSim", color: "blue",
    summary: "Practice driving and test match strategies with your team over LAN.",
  },
  bearparts: {
    category: "Build", image: "BearParts", color: "amber",
    summary: "Manage the shop queue from DXF upload to finished part.",
  },
  robots: {
    category: "Research", image: "RobotArchive", color: "mint",
    summary: "Explore CAD, code and build notes from top FRC robots since 2016.",
  },
  beartasks: {
    category: "Build", image: "BearTasks", color: "lilac",
    summary: "Plan projects, assign work and track deadlines with your team.",
  },
  elevator: {
    category: "Calculate", image: "ElevatorCalculator", color: "blue",
    summary: "Check reach and stage overlap at your target height.",
  },
  shot: {
    category: "Calculate", image: "ShotCalculator", color: "coral",
    summary: "Find the flywheel speed and motors for a reliable shot.",
  },
  parts: {
    category: "Research", image: "PartsMCP", color: "lime",
    summary: "Connect Claude to vendor CAD, dimensions and part numbers.",
  },
  batteries: {
    category: "Build", image: "BatteryHealth", color: "aqua",
    summary: "Log Battery Beak readings and track each battery’s health over time.",
  },
  spacers: {
    category: "Build", image: "SpacerMaker", color: "amber",
    summary: "Make spacers to 3D print, one at a time or a whole bed at once.",
  },
  pulleys: {
    category: "Build", image: "PulleyMaker", color: "lilac",
    summary: "Make 5 mm HTD belt pulleys to 3D print, sized to fit your shaft and bearings.",
  },
  nesting: {
    category: "Build", image: "NestingTool", color: "mint",
    summary: "Fit DXF and STEP parts onto a sheet for the laser or CNC with the least waste.",
  },
  "training-sim": {
    category: "Build", image: "TrainingSim", color: "lime",
    summary: "Practice swerve driving in your browser, past cones and robots that play defense.",
  },
};
