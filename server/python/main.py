import sys
import json
import numpy as np
import matplotlib
matplotlib.use("Agg")  # Non-interactive backend for server use
import matplotlib.pyplot as plt


def main():
    # Read output path from argv[1]
    if len(sys.argv) < 2:
        print("Usage: main.py <output_path>", file=sys.stderr)
        sys.exit(1)

    output_path = sys.argv[1]

    # Read JSON data from stdin
    try:
        raw_data = sys.stdin.read()
        snapshots = json.loads(raw_data)
    except json.JSONDecodeError as e:
        print(f"Failed to parse JSON from stdin: {e}", file=sys.stderr)
        sys.exit(1)

    if not snapshots:
        print("No snapshot data provided.", file=sys.stderr)
        sys.exit(1)

    def get_time_series(data, person_type):
        return np.array([s["counts"].get(person_type, 0) for s in data])

    fig, ax = plt.subplots()

    normal_series = get_time_series(snapshots, "N")
    contagious_series = get_time_series(snapshots, "C")

    ax.plot(normal_series, label="Normal")
    ax.plot(contagious_series, label="Contagious")

    ax.legend()
    ax.set_xlabel("Frame")
    ax.set_ylabel("Count")
    ax.set_title("Epidemics Progression")

    plt.savefig(output_path)
    plt.close(fig)


if __name__ == "__main__":
    main()
