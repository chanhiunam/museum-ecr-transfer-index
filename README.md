# Museum ECR Transfer Index

An interactive corpus explorer for the final project in Translation Technology in the Age of AI (2026R1).

The site contains:

- 500 bilingual National Palace Museum object-title records
- Search, category filters, object-facet filters, strategy filters, and human-checked filtering
- Linked Sankey, heatmap, and bilingual network visualizations
- Sortable corpus table with filtered CSV export
- Learning report, codebook, and AI use declaration
- English and Traditional Chinese interface switching

## Data

The public corpus is stored in `data/corpus.json`, with aggregate chart data in `data/analysis.json`. Source information is retained in each record.

## Local preview

The site is static and can be previewed from this directory with:

```bash
python3 -m http.server 8000
```

Then open <http://127.0.0.1:8000/>.

## GitHub Pages

Publish from the `main` branch and repository root. The entry point is `index.html`.
