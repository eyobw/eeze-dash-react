export default function AboutPage() {
  return (
    <div className="max-w-4xl mx-auto py-8 px-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        <div className="md:col-span-2">
          <article>
            <h2 className="text-2xl font-bold mb-2">eeze-Dash</h2>
            <p className="mb-4">
              eeze-Dash is a browser-based, client-side dashboard builder. It reads
              your data — JSON, CSV, TSV, or NDJSON — entirely in your browser and
              turns it into interactive charts. No account is needed and
              nothing is uploaded to a server; your file never leaves the page.
            </p>

            <h3 className="text-xl font-bold mt-6 mb-2">Getting started</h3>
            <ol className="list-decimal pl-5 mb-4 space-y-1">
              <li>
                <strong>Upload your data.</strong> On the home screen, choose a CSV,
                JSON, TSV, or NDJSON file. New here? Try the bundled{' '}
                <code>test-data-all-features.json</code> sample — it exercises every chart.
              </li>
              <li>
                <strong>Add charts.</strong> Open the left sidebar and click the icon
                for the chart you want. Each opens a short form where you pick the
                columns — and a filter where it applies — then click <strong>Draw</strong>.
              </li>
              <li>
                <strong>Arrange &amp; export.</strong> Drag and resize widgets on the
                grid, give the dashboard a title and notes, then export it as JSON,
                PNG, or PDF.
              </li>
            </ol>

            <h3 className="text-xl font-bold mt-6 mb-2">What you can do</h3>
            <ul className="list-disc pl-5 mb-4 space-y-1">
              <li>
                Build any of 14 chart types — including bar, line, area, pie, donut,
                histogram, scatter, bubble, treemap, radar, and box plots.
              </li>
              <li>
                Work with dates: eeze-Dash detects date columns and can plot a time
                axis, group rows by day, month, or year (count, sum, or average), and
                filter every chart and the table to a date range.
              </li>
              <li>Add free-text notes, and give the dashboard a title and description.</li>
              <li>Switch to the Table view to sort, search, and page through the raw data.</li>
              <li>
                Export as JSON, PNG, or PDF — and re-import a saved JSON layout or load
                a different data file at any time.
              </li>
              <li>Your work is saved in the browser, so it survives a page reload.</li>
            </ul>

            <h3 className="text-xl font-bold mt-6 mb-2">Run your own copy</h3>
            <p className="text-sm text-gray-600">
              eeze-Dash is open source (MIT) and ships as a static site, so you can
              self-host it anywhere. Get the code or contribute on{' '}
              <a href="https://github.com/eyobw/eeze-dash-react" className="text-blue-600 hover:underline">
                GitHub
              </a>
              .
            </p>
          </article>
        </div>

        <aside>
          <div className="bg-gray-50 rounded p-4 mb-4">
            <h4 className="font-bold mb-2">About the author</h4>
            <p className="text-sm">Built by Eyob, a web developer based in Finland.</p>
          </div>

          <div>
            <h4 className="font-bold mb-2">Links</h4>
            <ul className="list-none text-sm space-y-1">
              <li>
                <a href="https://github.com/eyobw/eeze-dash-react" className="text-blue-600 hover:underline">
                  GitHub
                </a>
              </li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
