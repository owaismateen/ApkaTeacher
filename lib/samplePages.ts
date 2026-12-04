export type SamplePresetKey = "cs" | "physics";

export interface SamplePreset {
  key: SamplePresetKey;
  label: string;
  subject: string;
  title: string;
  sampleTopic: string;
}

export const SAMPLE_PRESETS: Record<SamplePresetKey, SamplePreset> = {
  cs: {
    key: "cs",
    label: "University Sample: Computer Science - Binary Search Trees and Time Complexity",
    subject: "Computer Science",
    title: "Binary Search Trees and Time Complexity",
    sampleTopic:
      "University Data Structures & Algorithms: Binary Search Tree (BST) invariant (left < node < right), search, insertion, deletion (leaf, one child, two children inorder successor), balanced vs skewed tree height, and Big-O time complexity (O(log n) average vs O(n) worst case).",
  },
  physics: {
    key: "physics",
    label: "Science Sample: Physics - Electromagnetic Induction",
    subject: "Physics",
    title: "Electromagnetic Induction",
    sampleTopic:
      "Physics: Electromagnetic Induction — Magnetic Flux (Phi = B A cos theta), Faraday's Law of Electromagnetic Induction (epsilon = -N dPhi/dt), Lenz's Law (conservation of energy), and induced EMF in a moving magnet and coil with galvanometer.",
  },
};

export function createSampleTextbookImage(preset: SamplePresetKey): string {
  const canvas = document.createElement("canvas");
  canvas.width = 960;
  canvas.height = 640;
  const ctx = canvas.getContext("2d");

  if (!ctx) {
    return "";
  }

  ctx.fillStyle = "#FDFBF5";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = "#CBD5E1";
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 24, 912, 592);

  if (preset === "cs") {
    ctx.fillStyle = "#0F172A";
    ctx.font = "bold 28px sans-serif";
    ctx.fillText(
      "DATA STRUCTURES: BINARY SEARCH TREE (BST) & TIME COMPLEXITY",
      52,
      78
    );

    ctx.fillStyle = "#334155";
    ctx.font = "19px sans-serif";
    ctx.fillText(
      "BST Invariant: For every node X, keys(left subtree) < X.key < keys(right subtree)",
      52,
      118
    );

    const drawNode = (x: number, y: number, val: string, color: string) => {
      ctx.beginPath();
      ctx.arc(x, y, 28, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = "#0F172A";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = "#0F172A";
      ctx.font = "bold 20px sans-serif";
      ctx.fillText(val, x - 11, y + 7);
    };

    const drawEdge = (x1: number, y1: number, x2: number, y2: number) => {
      ctx.strokeStyle = "#475569";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    };

    drawEdge(260, 200, 150, 290);
    drawEdge(260, 200, 370, 290);
    drawEdge(150, 290, 95, 390);
    drawEdge(150, 290, 205, 390);
    drawEdge(370, 290, 315, 390);
    drawEdge(370, 290, 425, 390);

    drawNode(260, 200, "50", "#FEF3C7");
    drawNode(150, 290, "30", "#D1FAE5");
    drawNode(370, 290, "70", "#DBEAFE");
    drawNode(95, 390, "20", "#D1FAE5");
    drawNode(205, 390, "40", "#D1FAE5");
    drawNode(315, 390, "60", "#DBEAFE");
    drawNode(425, 390, "80", "#DBEAFE");

    ctx.fillStyle = "#0F172A";
    ctx.font = "bold 18px sans-serif";
    ctx.fillText("Inorder Traversal: 20, 30, 40, 50, 60, 70, 80 (Sorted)", 64, 468);

    ctx.strokeStyle = "#94A3B8";
    ctx.lineWidth = 2;
    ctx.strokeRect(510, 180, 395, 320);

    ctx.fillStyle = "#0F172A";
    ctx.font = "bold 21px sans-serif";
    ctx.fillText("Time Complexity Summary", 535, 222);

    ctx.font = "bold 18px sans-serif";
    ctx.fillStyle = "#047857";
    ctx.fillText("Balanced BST (Height h = O(log n)):", 535, 268);
    ctx.fillStyle = "#1E293B";
    ctx.font = "18px sans-serif";
    ctx.fillText("• Search / Insert / Delete: O(log n)", 535, 300);

    ctx.font = "bold 18px sans-serif";
    ctx.fillStyle = "#B91C1C";
    ctx.fillText("Skewed BST (Height h = O(n)):", 535, 360);
    ctx.fillStyle = "#1E293B";
    ctx.font = "18px sans-serif";
    ctx.fillText("• Sorted insert degenerates to list", 535, 392);
    ctx.fillText("• Search / Insert / Delete: O(n)", 535, 424);
    ctx.fillText("• Fix: AVL / Red-Black self-balancing", 535, 456);
  } else {
    ctx.fillStyle = "#0F172A";
    ctx.font = "bold 30px sans-serif";
    ctx.fillText("PHYSICS: ELECTROMAGNETIC INDUCTION", 56, 80);

    ctx.fillStyle = "#334155";
    ctx.font = "20px sans-serif";
    ctx.fillText(
      "Changing magnetic flux through a closed loop induces an electromotive force (EMF).",
      56,
      122
    );

    ctx.fillStyle = "#B45309";
    ctx.font = "bold 24px sans-serif";
    ctx.fillText("Faraday's Law:  ε = -N (ΔΦ / Δt)      Magnetic Flux:  Φ = B · A · cosθ", 56, 168);

    ctx.fillStyle = "#DC2626";
    ctx.fillRect(100, 270, 95, 76);
    ctx.fillStyle = "#2563EB";
    ctx.fillRect(195, 270, 95, 76);
    ctx.strokeStyle = "#0F172A";
    ctx.lineWidth = 3;
    ctx.strokeRect(100, 270, 190, 76);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 24px sans-serif";
    ctx.fillText("S", 138, 316);
    ctx.fillText("N", 234, 316);

    ctx.strokeStyle = "#047857";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(308, 308);
    ctx.lineTo(368, 308);
    ctx.lineTo(352, 296);
    ctx.moveTo(368, 308);
    ctx.lineTo(352, 320);
    ctx.stroke();
    ctx.fillStyle = "#047857";
    ctx.font = "bold 16px sans-serif";
    ctx.fillText("Motion v", 305, 286);

    for (let i = 0; i < 6; i++) {
      ctx.strokeStyle = "#B45309";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(410 + i * 26, 308, 16, 62, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.strokeStyle = "#0F172A";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(410, 370);
    ctx.lineTo(410, 455);
    ctx.lineTo(540, 455);
    ctx.lineTo(540, 370);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(475, 455, 28, 0, Math.PI * 2);
    ctx.fillStyle = "#FEF3C7";
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#0F172A";
    ctx.font = "bold 22px sans-serif";
    ctx.fillText("G", 466, 463);

    ctx.fillStyle = "#0F172A";
    ctx.font = "bold 20px sans-serif";
    ctx.fillText("Key Concepts:", 605, 255);
    ctx.font = "18px sans-serif";
    ctx.fillText("• Moving magnet changes flux Φ", 605, 292);
    ctx.fillText("• Galvanometer G deflects (I induced)", 605, 326);
    ctx.fillText("• Lenz's Law: induced current opposes", 605, 360);
    ctx.fillText("  the change in magnetic flux (- sign)", 605, 390);
    ctx.fillText("• Faster motion Δt ↓  ⇒  EMF ε ↑", 605, 426);
  }

  return canvas.toDataURL("image/jpeg", 0.75);
}

export type SampleMistakeKey = "math_mistake" | "code_mistake";

export interface SampleMistakePreset {
  key: SampleMistakeKey;
  label: string;
  subject: string;
  topicTitle: string;
  problemStatement: string;
  solutionText: string;
}

export const SAMPLE_MISTAKE_PRESETS: Record<
  SampleMistakeKey,
  SampleMistakePreset
> = {
  math_mistake: {
    key: "math_mistake",
    label: "Sample Math Mistake (Derivative & Quadratic)",
    subject: "Mathematics",
    topicTitle: "Chain Rule & Quadratic Formula",
    problemStatement:
      "Find the derivative of f(x) = (3x^2 - 5)^4, and solve 2x^2 - 5x - 3 = 0 using the quadratic formula.",
    solutionText: `Part A: Find f'(x) for f(x) = (3x^2 - 5)^4
Step 1: Apply power rule: f'(x) = 4(3x^2 - 5)^3
Step 2: Expand outer factor: f'(x) = 4(3x^2 - 5)^3

Part B: Solve 2x^2 - 5x - 3 = 0
Step 1: a = 2, b = -5, c = -3
Step 2: x = (-5 +/- sqrt((-5)^2 - 4(2)(-3))) / (2 * 2)
Step 3: x = (-5 +/- sqrt(25 - 24)) / 4
Step 4: x = (-5 +/- 1) / 4 => x = -1 or x = -1.5`,
  },
  code_mistake: {
    key: "code_mistake",
    label: "Sample Code Mistake (C++ Binary Search)",
    subject: "Computer Science",
    topicTitle: "Binary Search Off-by-One Bug",
    problemStatement:
      "Write a C++ binary search function that returns the index of target in a sorted array arr, or -1 if not present.",
    solutionText: `int binarySearch(vector<int>& arr, int target) {
  int low = 0;
  int high = arr.size();
  while (low < high) {
    int mid = (low + high) / 2;
    if (arr[mid] == target) return mid;
    else if (arr[mid] < target) low = mid;
    else high = mid - 1;
  }
  return -1;
}`,
  },
};
