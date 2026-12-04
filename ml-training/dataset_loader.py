"""
Dataset Loader & Augmentation Pipeline for AUTHENIX AI
Official Academic Project: AI-Based Document Forgery and Tampering Detection System
Supports: DocTamper, CASIA v2.0, IMD2020, and synthetic tampered document pairs.
"""

from pathlib import Path
from typing import Dict, List, Optional, Tuple
import cv2
import numpy as np
import torch
from torch.utils.data import Dataset


class DocumentTamperDataset(Dataset):
    """Loads (image, binary_tamper_mask, label) tuples from standard forensic directories."""

    def __init__(
        self,
        root_dir: str,
        dataset_type: str = "generic",
        image_size: int = 512,
        augment: bool = False,
    ) -> None:
        self.root = Path(root_dir)
        self.dataset_type = dataset_type
        self.image_size = image_size
        self.augment = augment
        self.samples: List[Tuple[Path, Optional[Path], int]] = []
        self._index_samples()

    def _index_samples(self) -> None:
        authentic_dir = self.root / "authentic"
        tampered_dir = self.root / "tampered"
        masks_dir = self.root / "masks"

        if authentic_dir.exists():
            for img_path in sorted(authentic_dir.glob("*.*")):
                if img_path.suffix.lower() in {".jpg", ".jpeg", ".png"}:
                    self.samples.append((img_path, None, 0))

        if tampered_dir.exists():
            for img_path in sorted(tampered_dir.glob("*.*")):
                if img_path.suffix.lower() in {".jpg", ".jpeg", ".png"}:
                    mask_candidate = masks_dir / f"{img_path.stem}.png"
                    self.samples.append(
                        (img_path, mask_candidate if mask_candidate.exists() else None, 1)
                    )

    def __len__(self) -> int:
        return len(self.samples)

    @staticmethod
    def compute_ela_channel(bgr: np.ndarray, quality: int = 90) -> np.ndarray:
        ok, enc = cv2.imencode(".jpg", bgr, [int(cv2.IMWRITE_JPEG_QUALITY), quality])
        if not ok:
            return np.zeros(bgr.shape[:2], dtype=np.float32)
        recomp = cv2.imdecode(enc, cv2.IMREAD_COLOR)
        diff = np.abs(bgr.astype(np.float32) - recomp.astype(np.float32)).mean(axis=2)
        return np.clip(diff * 12.0 / 255.0, 0.0, 1.0)

    def __getitem__(self, idx: int) -> Dict[str, torch.Tensor]:
        img_path, mask_path, label = self.samples[idx]
        bgr = cv2.imread(str(img_path), cv2.IMREAD_COLOR)
        if bgr is None:
            raise FileNotFoundError(f"Unable to read image: {img_path}")

        bgr = cv2.resize(bgr, (self.image_size, self.image_size))
        ela = self.compute_ela_channel(bgr)
        rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0

        if mask_path is not None and mask_path.exists():
            mask = cv2.imread(str(mask_path), cv2.IMREAD_GRAYSCALE)
            mask = cv2.resize(mask, (self.image_size, self.image_size), interpolation=cv2.INTER_NEAREST)
            mask = (mask > 127).astype(np.float32)
        else:
            mask = np.zeros((self.image_size, self.image_size), dtype=np.float32)

        if self.augment and np.random.rand() > 0.5:
            rgb = np.fliplr(rgb).copy()
            ela = np.fliplr(ela).copy()
            mask = np.fliplr(mask).copy()

        # 4-channel tensor: RGB + ELA residual map
        stacked = np.dstack([rgb, ela[..., None]])
        tensor_x = torch.from_numpy(stacked).permute(2, 0, 1).float()
        tensor_mask = torch.from_numpy(mask).unsqueeze(0).float()
        tensor_label = torch.tensor(label, dtype=torch.float32)

        return {"image": tensor_x, "mask": tensor_mask, "label": tensor_label}
