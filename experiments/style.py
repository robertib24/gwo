import matplotlib as mpl
from matplotlib import font_manager

COLORS = {
    "GWO": "#1f4e9c",
    "GWO without C": "#6aa9de",
    "PSO": "#d9792b",
    "DE": "#3b8f5a",
    "P&O": "#6f6f6f",
}
ROLES = {"α": "#c62828", "β": "#ef6c00", "δ": "#e0a800", "ω": "#8a99a6"}
CURVE = "#3a3a3a"
MUTED = "#9a9a9a"


def apply():
    available = {f.name for f in font_manager.fontManager.ttflist}
    family = next((f for f in ("Inter", "Segoe UI", "Helvetica Neue", "Arial") if f in available), "DejaVu Sans")
    mpl.rcParams.update(
        {
            "font.family": family,
            "font.size": 9.5,
            "axes.titlesize": 10.5,
            "axes.titleweight": "semibold",
            "axes.titlelocation": "left",
            "axes.labelsize": 9.5,
            "axes.labelcolor": "#333333",
            "axes.edgecolor": "#b5b5b5",
            "axes.linewidth": 0.8,
            "axes.spines.top": False,
            "axes.spines.right": False,
            "axes.grid": True,
            "axes.axisbelow": True,
            "grid.color": "#ececec",
            "grid.linewidth": 0.7,
            "xtick.color": "#555555",
            "ytick.color": "#555555",
            "xtick.major.size": 3,
            "ytick.major.size": 3,
            "legend.frameon": False,
            "legend.fontsize": 9,
            "lines.linewidth": 1.6,
            "figure.dpi": 110,
            "savefig.dpi": 200,
            "savefig.bbox": "tight",
            "savefig.pad_inches": 0.08,
        }
    )
