import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DashboardProvider } from '@/context/DashboardContext';
import DashboardPage from '@/components/dashboard/DashboardPage';
import AboutPage from '@/components/about/AboutPage';
import { encodeDashboard } from '@/utils/shareLink';
import { saveData, saveDashboard } from '@/utils/sessionStorageHelper';
import type { DashboardState } from '@/types';

const sampleData = [
  { name: 'Alice', age: 30, city: 'Helsinki', salary: 55000, department: 'Engineering', gender: 'F', years_exp: 5 },
  { name: 'Bob', age: 25, city: 'Helsinki', salary: 48000, department: 'Marketing', gender: 'M', years_exp: 3 },
  { name: 'Carol', age: 35, city: 'Espoo', salary: 62000, department: 'Engineering', gender: 'F', years_exp: 8 },
  { name: 'Dave', age: 28, city: 'Espoo', salary: 51000, department: 'Sales', gender: 'M', years_exp: 4 },
  { name: 'Eve', age: 32, city: 'Helsinki', salary: 58000, department: 'Engineering', gender: 'F', years_exp: 6 },
  { name: 'Frank', age: 27, city: 'Tampere', salary: 47000, department: 'Marketing', gender: 'M', years_exp: 2 },
  { name: 'Grace', age: 40, city: 'Tampere', salary: 70000, department: 'Engineering', gender: 'F', years_exp: 12 },
  { name: 'Hank', age: 33, city: 'Helsinki', salary: 54000, department: 'Sales', gender: 'M', years_exp: 7 },
  { name: 'Iris', age: 29, city: 'Espoo', salary: 52000, department: 'Marketing', gender: 'F', years_exp: 4 },
  { name: 'Jack', age: 38, city: 'Tampere', salary: 65000, department: 'Engineering', gender: 'M', years_exp: 10 },
];

function renderDashboard() {
  return render(
    <MemoryRouter>
      <DashboardProvider>
        <DashboardPage />
      </DashboardProvider>
    </MemoryRouter>
  );
}

function uploadFile(container: HTMLElement) {
  const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
  const file = new File(
    [JSON.stringify(sampleData)],
    'test.json',
    { type: 'application/json' }
  );
  fireEvent.change(fileInput, { target: { files: [file] } });
}

beforeEach(() => {
  sessionStorage.clear();
});

describe('Integration: Upload Flow', () => {
  it('shows upload prompt initially', () => {
    renderDashboard();
    expect(screen.getByText('eeze-Dash')).toBeInTheDocument();
    expect(screen.getByText(/Upload your data in JSON, CSV, TSV, or NDJSON format/)).toBeInTheDocument();
  });

  it('shows sidebar and dashboard after file upload', async () => {
    const { container } = renderDashboard();
    uploadFile(container);

    await waitFor(() => {
      // The prompt is replaced by the sidebar (Dashboard tab) and the toolbar.
      expect(screen.getByRole('button', { name: 'Dashboard' })).toBeInTheDocument();
      expect(screen.getByText('Clear Dashboard')).toBeInTheDocument();
    });
  });

  it('sidebar has chart creation buttons after upload', async () => {
    const { container } = renderDashboard();
    uploadFile(container);

    await waitFor(() => {
      expect(screen.getByText('Line Chart')).toBeInTheDocument();
      expect(screen.getByText('Pie Chart')).toBeInTheDocument();
      expect(screen.getByText('Multi Bar')).toBeInTheDocument();
      expect(screen.getByText('Box Plot')).toBeInTheDocument();
    });
  });

  it('can switch to table tab', async () => {
    const { container } = renderDashboard();
    uploadFile(container);

    await waitFor(() => {
      expect(screen.getByText('Tables')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Tables'));

    await waitFor(() => {
      expect(screen.getByText('Table')).toBeInTheDocument();
      expect(screen.getByPlaceholderText('Search')).toBeInTheDocument();
    });
  });

  it('table shows data columns and rows', async () => {
    const { container } = renderDashboard();
    uploadFile(container);

    await waitFor(() => {
      expect(screen.getByText('Tables')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Tables'));

    await waitFor(() => {
      // Column headers
      expect(screen.getByText('name')).toBeInTheDocument();
      expect(screen.getByText('age')).toBeInTheDocument();
      expect(screen.getByText('city')).toBeInTheDocument();
      // Data values
      expect(screen.getByText('Alice')).toBeInTheDocument();
      expect(screen.getAllByText('Helsinki').length).toBeGreaterThan(0);
    });
  });

  it('table search filters rows', async () => {
    const { container } = renderDashboard();
    uploadFile(container);

    await waitFor(() => {
      expect(screen.getByText('Tables')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Tables'));

    await waitFor(() => {
      expect(screen.getByPlaceholderText('Search')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText('Search'), {
      target: { value: 'Alice' },
    });

    await waitFor(() => {
      expect(screen.getByText('Alice')).toBeInTheDocument();
      expect(screen.queryByText('Bob')).not.toBeInTheDocument();
    });
  });
});

describe('Integration: Pie Chart via ConfigModal', () => {
  it('opens the pie config modal and lists bar/pie columns', async () => {
    const { container } = renderDashboard();
    uploadFile(container);

    await waitFor(() => expect(screen.getByText('Pie Chart')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Pie Chart'));

    await waitFor(() => {
      expect(screen.getByText('Pie Chart settings')).toBeInTheDocument();
      expect(screen.getByText('gender')).toBeInTheDocument();
      expect(screen.getByText('city')).toBeInTheDocument();
    });
  });

  it('creates a pie chart widget for a selected column', async () => {
    const { container } = renderDashboard();
    uploadFile(container);

    await waitFor(() => expect(screen.getByText('Pie Chart')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Pie Chart'));

    await waitFor(() => expect(screen.getByText('gender')).toBeInTheDocument());
    const radio = screen.getByText('gender').closest('label')?.querySelector('input');
    if (radio) fireEvent.click(radio);

    fireEvent.click(screen.getByText('Draw'));

    await waitFor(() => {
      expect(screen.getByText('Pie Chart for gender')).toBeInTheDocument();
    });
  });
});

describe('Integration: Histogram via ConfigModal', () => {
  it('creates a histogram widget for a selected numeric column', async () => {
    const { container } = renderDashboard();
    uploadFile(container);

    await waitFor(() => expect(screen.getByText('Histogram')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Histogram'));

    await waitFor(() => expect(screen.getByText('age')).toBeInTheDocument());
    const radio = screen.getByText('age').closest('label')?.querySelector('input');
    expect(radio).toBeTruthy();
    fireEvent.click(radio!);

    fireEvent.click(screen.getByText('Draw'));

    await waitFor(() => {
      expect(screen.getByText('Histogram of age')).toBeInTheDocument();
    });
  });
});

describe('Integration: Box Plot via ConfigModal', () => {
  it('creates a box plot widget', async () => {
    const { container } = renderDashboard();
    uploadFile(container);

    await waitFor(() => expect(screen.getByText('Box Plot')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Box Plot'));

    await waitFor(() => expect(screen.getByText('Box Plot settings')).toBeInTheDocument());
    const checkbox = screen.getByText('age').closest('label')?.querySelector('input');
    if (checkbox) fireEvent.click(checkbox);

    fireEvent.click(screen.getByText('Draw'));

    await waitFor(() => {
      const boxPlotElements = screen.getAllByText('Box Plot');
      expect(boxPlotElements.length).toBeGreaterThanOrEqual(2);
    });
  });
});

describe('Integration: Delete Dashboard', () => {
  it('shows delete confirmation modal', async () => {
    const { container } = renderDashboard();
    uploadFile(container);

    await waitFor(() => {
      expect(screen.getByText('Clear Dashboard')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Clear Dashboard'));

    await waitFor(() => {
      expect(screen.getByText(/Are you sure you want to delete/)).toBeInTheDocument();
    });
  });

  it('clears dashboard on confirm', async () => {
    const { container } = renderDashboard();
    uploadFile(container);

    await waitFor(() => {
      expect(screen.getByText('Clear Dashboard')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Clear Dashboard'));

    await waitFor(() => {
      expect(screen.getByText('Ok')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Ok'));

    await waitFor(() => {
      // Should return to upload prompt
      expect(screen.getByText('eeze-Dash')).toBeInTheDocument();
    });
  });
});

describe('Integration: About Page', () => {
  it('renders about page content', () => {
    render(
      <MemoryRouter initialEntries={['/about']}>
        <AboutPage />
      </MemoryRouter>
    );

    expect(screen.getByText('eeze-Dash')).toBeInTheDocument();
    expect(screen.getByText(/nothing is uploaded to a server/)).toBeInTheDocument();
    expect(screen.getByText('Getting started')).toBeInTheDocument();
    expect(screen.getByText('What you can do')).toBeInTheDocument();
  });
});

describe('Integration: Dashboard title and description', () => {
  it('persists the title and description across a remount', async () => {
    const { container, unmount } = renderDashboard();
    uploadFile(container);

    await waitFor(() => expect(screen.getByText('Untitled dashboard')).toBeInTheDocument());

    fireEvent.click(screen.getByText('Untitled dashboard'));
    const titleInput = screen.getByLabelText('Dashboard title');
    fireEvent.change(titleInput, { target: { value: 'Sales 2026' } });
    fireEvent.blur(titleInput);
    await waitFor(() => expect(screen.getByText('Sales 2026')).toBeInTheDocument());

    fireEvent.click(screen.getByText('Add notes…'));
    const descInput = screen.getByLabelText('Dashboard description');
    fireEvent.change(descInput, { target: { value: 'Regional sales tracker' } });
    fireEvent.blur(descInput);
    await waitFor(() => expect(screen.getByText('Regional sales tracker')).toBeInTheDocument());

    // Remount — restores from sessionStorage
    unmount();
    renderDashboard();

    await waitFor(() => {
      expect(screen.getByText('Sales 2026')).toBeInTheDocument();
      expect(screen.getByText('Regional sales tracker')).toBeInTheDocument();
    });
  });
});

describe('Integration: Routing', () => {
  it('renders dashboard at /', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <DashboardProvider>
          <DashboardPage />
        </DashboardProvider>
      </MemoryRouter>
    );
    expect(screen.getByText('eeze-Dash')).toBeInTheDocument();
  });

  it('renders about page at /about', () => {
    render(
      <MemoryRouter initialEntries={['/about']}>
        <AboutPage />
      </MemoryRouter>
    );
    expect(screen.getByText('eeze-Dash')).toBeInTheDocument();
  });
});

describe('Integration: Edit widget', () => {
  it('re-renders a widget under a new name after editing its config', async () => {
    const { container } = renderDashboard();
    uploadFile(container);

    // Create a pie chart for gender
    await waitFor(() => expect(screen.getByText('Pie Chart')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Pie Chart'));
    await waitFor(() => expect(screen.getByText('gender')).toBeInTheDocument());
    fireEvent.click(screen.getByText('gender').closest('label')!.querySelector('input')!);
    fireEvent.click(screen.getByText('Draw'));
    await waitFor(() => expect(screen.getByText('Pie Chart for gender')).toBeInTheDocument());

    // Edit it to use city instead
    fireEvent.click(screen.getByTitle('Edit chart'));
    await waitFor(() => expect(screen.getByText('Pie Chart settings')).toBeInTheDocument());
    fireEvent.click(screen.getByText('city').closest('label')!.querySelector('input')!);
    fireEvent.click(screen.getByText('Draw'));

    await waitFor(() => {
      expect(screen.getByText('Pie Chart for city')).toBeInTheDocument();
      expect(screen.queryByText('Pie Chart for gender')).not.toBeInTheDocument();
    });
  });
});

describe('Integration: Note widget', () => {
  it('adds a note, edits its text, and persists it', async () => {
    const { container, unmount } = renderDashboard();
    uploadFile(container);

    await waitFor(() => expect(screen.getByText('Add note')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Add note'));

    await waitFor(() => expect(screen.getByText('Empty note — click to edit')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Empty note — click to edit'));
    const textarea = screen.getByLabelText('Edit note');
    fireEvent.change(textarea, { target: { value: 'Q3 up 12%' } });
    fireEvent.blur(textarea);
    await waitFor(() => expect(screen.getByText('Q3 up 12%')).toBeInTheDocument());

    unmount();
    renderDashboard();
    await waitFor(() => expect(screen.getByText('Q3 up 12%')).toBeInTheDocument());
  });
});

describe('Integration: Import dashboard', () => {
  it('restores a dashboard from an imported JSON file', async () => {
    const { container } = renderDashboard();
    uploadFile(container); // get into the dashboard view first

    await waitFor(() => expect(screen.getByLabelText('Import dashboard file')).toBeInTheDocument());

    const dashboard = {
      version: 1,
      title: 'Imported Board',
      description: 'imported notes',
      widgets: [{ id: 'w1', config: { type: 'pieChart', column: 'gender' } }],
      layouts: [{ i: 'w1', x: 0, y: 0, w: 2, h: 2 }],
      data: sampleData,
    };
    const file = new File([JSON.stringify(dashboard)], 'board.json', { type: 'application/json' });
    fireEvent.change(screen.getByLabelText('Import dashboard file'), { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByText('Imported Board')).toBeInTheDocument();
      expect(screen.getByText('Pie Chart for gender')).toBeInTheDocument();
    });
  });
});

describe('Integration: Image export buttons', () => {
  it('shows Export PNG and Export PDF after upload', async () => {
    const { container } = renderDashboard();
    uploadFile(container);
    await waitFor(() => {
      expect(screen.getByText('Export PNG')).toBeInTheDocument();
      expect(screen.getByText('Export PDF')).toBeInTheDocument();
    });
  });
});

describe('Integration: Rename chart', () => {
  it('keeps a custom title after editing the chart config', async () => {
    const { container } = renderDashboard();
    uploadFile(container);

    // Create a pie chart for gender
    await waitFor(() => expect(screen.getByText('Pie Chart')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Pie Chart'));
    await waitFor(() => expect(screen.getByText('gender')).toBeInTheDocument());
    fireEvent.click(screen.getByText('gender').closest('label')!.querySelector('input')!);
    fireEvent.click(screen.getByText('Draw'));
    await waitFor(() => expect(screen.getByText('Pie Chart for gender')).toBeInTheDocument());

    // Rename it
    fireEvent.click(screen.getByText('Pie Chart for gender'));
    const input = screen.getByLabelText('Rename widget');
    fireEvent.change(input, { target: { value: 'My Pie' } });
    fireEvent.blur(input);
    await waitFor(() => expect(screen.getByText('My Pie')).toBeInTheDocument());

    // Edit its column to city — custom title must survive
    fireEvent.click(screen.getByTitle('Edit chart'));
    await waitFor(() => expect(screen.getByText('Pie Chart settings')).toBeInTheDocument());
    fireEvent.click(screen.getByText('city').closest('label')!.querySelector('input')!);
    fireEvent.click(screen.getByText('Draw'));

    await waitFor(() => {
      expect(screen.getByText('My Pie')).toBeInTheDocument();
      expect(screen.queryByText('Pie Chart for city')).not.toBeInTheDocument();
    });
  });
});

describe('Integration: Input formats', () => {
  it('loads a .tsv file into the dashboard', async () => {
    const { container } = renderDashboard();
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const tsv = 'name\tage\tcity\nAlice\t30\tHelsinki\nBob\t25\tEspoo';
    const file = new File([tsv], 'data.tsv', { type: 'text/tab-separated-values' });
    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByText('Clear Dashboard')).toBeInTheDocument();
    });
  });

  it('shows an error and stays on the prompt for an unsupported file', async () => {
    const { container } = renderDashboard();
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByText('Unsupported file type: .txt')).toBeInTheDocument();
    });
    expect(screen.getByText('eeze-Dash')).toBeInTheDocument();
  });
});

describe('Integration: Line chart date bucketing', () => {
  it('reveals Bucket/Measure for a date X and creates a bucketed widget', async () => {
    const { container } = renderDashboard();
    const dated = [
      { when: '2026-01-05', amount: 10 },
      { when: '2026-02-20', amount: 20 },
      { when: '2026-03-25', amount: 30 },
    ];
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(fileInput, {
      target: { files: [new File([JSON.stringify(dated)], 'd.json', { type: 'application/json' })] },
    });

    await waitFor(() => expect(screen.getByText('Line Chart')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Line Chart'));

    // X defaults to the date column 'when' -> Bucket appears; Measure hidden until a bucket is chosen.
    await waitFor(() => expect(screen.getByText('Bucket by')).toBeInTheDocument());
    expect(screen.queryByText('Measure')).not.toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Month'));
    await waitFor(() => expect(screen.getByText('Measure')).toBeInTheDocument());

    // Count is the default measure -> no Y column required -> Draw closes the modal.
    fireEvent.click(screen.getByText('Draw'));
    await waitFor(() => expect(screen.queryByText('Bucket by')).not.toBeInTheDocument());
  });
});

describe('Integration: Global date-range filter', () => {
  it('filters the table to the chosen window and Clear restores it', async () => {
    const { container } = renderDashboard();
    const dated = [
      { when: '2026-01-01', name: 'Alpha' },
      { when: '2026-03-15', name: 'Beta' },
      { when: '2026-06-30', name: 'Gamma' },
    ];
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(fileInput, {
      target: { files: [new File([JSON.stringify(dated)], 'd.json', { type: 'application/json' })] },
    });

    await waitFor(() => expect(screen.getByText('Tables')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Tables'));
    await waitFor(() => expect(screen.getByText('Alpha')).toBeInTheDocument());

    // Narrow to Feb–Apr: only Beta remains.
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-02-01' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-04-01' } });
    await waitFor(() => {
      expect(screen.queryByText('Alpha')).not.toBeInTheDocument();
      expect(screen.getByText('Beta')).toBeInTheDocument();
      expect(screen.queryByText('Gamma')).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Clear dates'));
    await waitFor(() => expect(screen.getByText('Alpha')).toBeInTheDocument());
  });
});

describe('Integration: Shareable link', () => {
  afterEach(() => {
    window.location.hash = '';
  });

  it('restores a dashboard from a #d= link and clears the hash', async () => {
    const shared: DashboardState = {
      data: [{ a: 1 }, { a: 2 }],
      widgets: [],
      layouts: [],
      analysis: null,
      title: 'Shared Dash',
      description: '',
      dateFilter: null,
    };
    window.location.hash = `d=${await encodeDashboard(shared)}`;

    renderDashboard();

    await waitFor(() => expect(screen.getByText('Shared Dash')).toBeInTheDocument());
    expect(window.location.hash).toBe('');
  });

  it('clears an invalid #d= link and falls back to the upload prompt', async () => {
    window.location.hash = 'd=not-a-valid-payload';

    renderDashboard();

    // Bad link -> no shared dashboard; empty session -> the upload prompt stays.
    await waitFor(() => expect(window.location.hash).toBe(''));
    expect(screen.getByText('Choose File')).toBeInTheDocument();
  });

  it('keeps the existing dashboard when the user declines a shared link', async () => {
    saveData([{ x: 1 }]);
    saveDashboard('My Existing Dash', '', [], []);
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const shared: DashboardState = {
      data: [{ a: 1 }], widgets: [], layouts: [], analysis: null,
      title: 'Shared Dash', description: '', dateFilter: null,
    };
    window.location.hash = `d=${await encodeDashboard(shared)}`;

    renderDashboard();

    await waitFor(() => expect(screen.getByText('My Existing Dash')).toBeInTheDocument());
    expect(screen.queryByText('Shared Dash')).not.toBeInTheDocument();
    confirmSpy.mockRestore();
  });

  it('loads the shared dashboard when the user confirms over an existing one', async () => {
    saveData([{ x: 1 }]);
    saveDashboard('My Existing Dash', '', [], []);
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const shared: DashboardState = {
      data: [{ a: 1 }], widgets: [], layouts: [], analysis: null,
      title: 'Shared Dash', description: '', dateFilter: null,
    };
    window.location.hash = `d=${await encodeDashboard(shared)}`;

    renderDashboard();

    await waitFor(() => expect(screen.getByText('Shared Dash')).toBeInTheDocument());
    confirmSpy.mockRestore();
  });

  it('copies a share link to the clipboard from the toolbar', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });

    const { container } = renderDashboard();
    uploadFile(container);

    await waitFor(() => expect(screen.getByText('Share link')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Share link'));

    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    expect(writeText.mock.calls[0][0]).toContain('#d=');
  });
});
