"""
PyTorch Training & Evaluation Pipeline for AUTHENIX AI
Official Academic Project: AI-Based Document Forgery and Tampering Detection System
"""

import argparse
from pathlib import Path
import numpy as np
from sklearn.metrics import f1_score, precision_score, recall_score, roc_auc_score
import torch
import torch.nn as nn
from torch.utils.data import DataLoader, random_split
from dataset_loader import DocumentTamperDataset


class TamperLocalizerNet(nn.Module):
    """Dual-head U-Net style encoder-decoder for mask localization + tamper classification."""

    def __init__(self, in_channels: int = 4) -> None:
        super().__init__()
        self.enc1 = self._block(in_channels, 32)
        self.enc2 = self._block(32, 64)
        self.enc3 = self._block(64, 128)
        self.pool = nn.MaxPool2d(2)
        self.up2 = nn.ConvTranspose2d(128, 64, kernel_size=2, stride=2)
        self.dec2 = self._block(128, 64)
        self.up1 = nn.ConvTranspose2d(64, 32, kernel_size=2, stride=2)
        self.dec1 = self._block(64, 32)
        self.mask_head = nn.Conv2d(32, 1, kernel_size=1)
        self.cls_head = nn.Sequential(
            nn.AdaptiveAvgPool2d(1),
            nn.Flatten(),
            nn.Linear(128, 1),
        )

    @staticmethod
    def _block(in_c: int, out_c: int) -> nn.Sequential:
        return nn.Sequential(
            nn.Conv2d(in_c, out_c, 3, padding=1),
            nn.BatchNorm2d(out_c),
            nn.ReLU(inplace=True),
            nn.Conv2d(out_c, out_c, 3, padding=1),
            nn.BatchNorm2d(out_c),
            nn.ReLU(inplace=True),
        )

    def forward(self, x: torch.Tensor):
        e1 = self.enc1(x)
        e2 = self.enc2(self.pool(e1))
        e3 = self.enc3(self.pool(e2))

        d2 = self.dec2(torch.cat([self.up2(e3), e2], dim=1))
        d1 = self.dec1(torch.cat([self.up1(d2), e1], dim=1))

        mask_logits = self.mask_head(d1)
        cls_logits = self.cls_head(e3).squeeze(1)
        return cls_logits, mask_logits


def compute_iou(pred_mask: np.ndarray, true_mask: np.ndarray) -> float:
    inter = np.logical_and(pred_mask, true_mask).sum()
    union = np.logical_or(pred_mask, true_mask).sum()
    return float(inter / union) if union > 0 else 1.0


def evaluate(model: nn.Module, loader: DataLoader, device: torch.device) -> dict:
    model.eval()
    y_true, y_prob, ious = [], [], []
    with torch.no_grad():
        for batch in loader:
            x = batch["image"].to(device)
            labels = batch["label"].numpy()
            masks = batch["mask"].numpy() > 0.5
            cls_logits, mask_logits = model(x)
            probs = torch.sigmoid(cls_logits).cpu().numpy()
            pred_masks = (torch.sigmoid(mask_logits).cpu().numpy() > 0.5)

            y_true.extend(labels.tolist())
            y_prob.extend(probs.tolist())
            for pm, tm in zip(pred_masks, masks):
                ious.append(compute_iou(pm[0], tm[0]))

    y_pred = [1 if p >= 0.5 else 0 for p in y_prob]
    return {
        "precision": precision_score(y_true, y_pred, zero_division=0),
        "recall": recall_score(y_true, y_pred, zero_division=0),
        "f1": f1_score(y_true, y_pred, zero_division=0),
        "roc_auc": roc_auc_score(y_true, y_prob) if len(set(y_true)) > 1 else 0.0,
        "mean_iou": float(np.mean(ious)) if ious else 0.0,
    }


def main():
    parser = argparse.ArgumentParser(description="Train AUTHENIX AI Tamper Localization Model")
    parser.add_argument("--data-dir", required=True, help="Path to dataset root (authentic/, tampered/, masks/)")
    parser.add_argument("--epochs", type=int, default=20)
    parser.add_argument("--batch-size", type=int, default=8)
    parser.add_argument("--lr", type=float, default=3e-4)
    parser.add_argument("--checkpoint-out", default="checkpoints/authenix_unet.pt")
    args = parser.parse_args()

    full_ds = DocumentTamperDataset(args.data_dir, augment=True)
    if len(full_ds) == 0:
        raise RuntimeError(f"No valid training samples found under {args.data_dir}")

    val_size = max(1, int(0.2 * len(full_ds)))
    train_size = len(full_ds) - val_size
    train_ds, val_ds = random_split(full_ds, [train_size, val_size])

    train_loader = DataLoader(train_ds, batch_size=args.batch_size, shuffle=True)
    val_loader = DataLoader(val_ds, batch_size=args.batch_size, shuffle=False)

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    model = TamperLocalizerNet(in_channels=4).to(device)
    optimizer = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=1e-4)
    bce = nn.BCEWithLogitsLoss()

    best_f1 = -1.0
    out_path = Path(args.checkpoint_out)
    out_path.parent.mkdir(parents=True, exist_ok=True)

    for epoch in range(1, args.epochs + 1):
        model.train()
        total_loss = 0.0
        for batch in train_loader:
            x = batch["image"].to(device)
            y_cls = batch["label"].to(device)
            y_mask = batch["mask"].to(device)

            optimizer.zero_grad()
            cls_logits, mask_logits = model(x)
            loss = bce(cls_logits, y_cls) + bce(mask_logits, y_mask)
            loss.backward()
            optimizer.step()
            total_loss += loss.item()

        metrics = evaluate(model, val_loader, device)
        print(f"Epoch {epoch}/{args.epochs} | Loss={total_loss:.4f} | Metrics={metrics}")
        if metrics["f1"] > best_f1:
            best_f1 = metrics["f1"]
            torch.save({"model_state": model.state_dict(), "metrics": metrics}, out_path)


if __name__ == "__main__":
    main()
