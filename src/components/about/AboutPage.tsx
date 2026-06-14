export default function AboutPage() {
  return (
    <div className="max-w-4xl mx-auto py-8 px-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        <div className="md:col-span-2">
          <article>
            <h2 className="text-2xl font-bold mb-2">Customizable Dash App</h2>
            <p className="text-sm text-gray-500 mb-4">
              June, 2026 by{' '}
              <a
                href="https://twitter.com/eyobw"
                className="text-blue-600 hover:underline"
              >
                eyobw
              </a>
            </p>

            <p className="mb-4">
              Customizable-Dash is a browser based client side dashboard framework.
              It reads a dataset — in JSON, CSV, TSV, or NDJSON — entirely in your
              browser (nothing is sent to a server) and lets you design a dashboard
              from it: frequency bar, pie and donut charts; histograms and box plots
              for distributions; grouped, stacked and horizontal bars for comparisons;
              line and area charts for sequential data; scatter and bubble charts for
              relationships; plus treemap and radar charts.
            </p>

            <hr className="my-4" />

            <blockquote className="border-l-4 border-gray-300 pl-4 my-4">
              <p className="font-bold">
                Upload your data, then open the left sidebar and click the icon for
                the chart you want to create. Each chart opens a short form where you
                choose the columns — and a filter where it applies — before drawing it
                onto the grid.
              </p>
            </blockquote>

            <p className="mb-4">
              A chart&apos;s form — the <strong>Line Chart</strong>, for example —
              lets you optionally filter the data and choose the X value and one or
              more Y values:
            </p>
            <img src="/images/prof_salary.png" alt="Line chart form" className="max-w-full mb-4" />

            <h3 className="text-xl font-bold mt-6 mb-2">What you can do</h3>
            <ul className="list-disc pl-5 mb-4 space-y-1">
              <li>Build any of 14 chart types and arrange them on a drag-and-resize grid.</li>
              <li>Add free-text notes, and give the dashboard a title and description.</li>
              <li>Switch to the Table view to inspect the raw data.</li>
              <li>
                Export the dashboard as JSON, PNG, or PDF — and re-import a saved JSON
                layout or load a different data file at any time.
              </li>
              <li>Your work is saved in the browser, so it survives a page reload.</li>
            </ul>

            <h3 className="text-xl font-bold mt-6 mb-2">Getting Started</h3>
            <p className="mb-2">
              Install the application and run the dev server:
            </p>
            <pre className="bg-gray-100 p-3 rounded mb-2">
              <code>npm install</code>
            </pre>
            <pre className="bg-gray-100 p-3 rounded mb-2">
              <code>npm run dev</code>
            </pre>
            <p className="text-sm text-gray-600">
              The application should start on your default browser at{' '}
              <a href="http://localhost:5173" className="text-blue-600 hover:underline">
                http://localhost:5173
              </a>
            </p>
          </article>
        </div>

        <aside>
          <div className="bg-gray-50 rounded p-4 mb-4">
            <h4 className="font-bold mb-2">About Me</h4>
            <p className="text-sm">I am Eyob, Web developer, and I live in Finland.</p>
          </div>

          <div className="mb-4">
            <h4 className="font-bold mb-2">My works</h4>
            <ul className="list-none text-sm">
              <li>
                <a href="https://etmdb.com" className="text-blue-600 hover:underline">
                  EtMDB
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="font-bold mb-2">Links</h4>
            <ul className="list-none text-sm space-y-1">
              <li>
                <a href="https://github.com/eyobw" className="text-blue-600 hover:underline">
                  GitHub
                </a>
              </li>
              <li>
                <a href="https://twitter.com/eyobw" className="text-blue-600 hover:underline">
                  Twitter
                </a>
              </li>
              <li>
                <a href="https://facebook.com/eyobw" className="text-blue-600 hover:underline">
                  Facebook
                </a>
              </li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
