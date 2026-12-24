function K = tune_dc_motor(nAgents, iters)
%TUNE_DC_MOTOR  GWO tunes the PID gains; every wolf is one Simulink run of dc_motor_pid.
%   Writes data/dc_motor_simulink.csv (pytest compares it with the Python model) and two
%   figures in results/dc_motor/.

    if nargin < 2
        nAgents = 20;
        iters = 30;
    end
    root = fileparts(fileparts(mfilename('fullpath')));
    setup = jsondecode(fileread(fullfile(root, 'data', 'dc_motor.json')));
    mdl = build_dc_motor(setup);

    % keep the model compiled between runs: only the gains change
    set_param(mdl, 'FastRestart', 'on');
    release = onCleanup(@() set_param(mdl, 'FastRestart', 'off'));

    fprintf('Tuning with %d simulations...\n', nAgents * iters);
    limits = [setup.controller.gain_min, setup.controller.gain_max];
    rng(0);
    started = tic;
    [K, J, trace] = gwo(@(X) pack_cost(mdl, X, setup), limits([1 1 1]), limits([2 2 2]), nAgents, iters);
    fprintf('Kp = %.4f, Ki = %.4f, Kd = %.4f, ITAE = %.3fe-3 (%.0f s)\n', K, 1000 * J, toc(started));

    % the same speed step, now with a load that the tuning has not seen
    names = {'Ziegler-Nichols', 'published GWO gains', 'GWO in Simulink'};
    gains = [24.87 186.66 0.83; 6.90 0.56 0.93; K];
    rows = [];
    for k = 1:3
        r = simulate(mdl, gains(k, :), setup.load_test.T_end, setup.load_test.load);
        n = numel(r.t);
        load_torque = setup.load_test.load * (r.t >= setup.load_test.load_at - 1e-9);
        rows = [rows; k * ones(n, 1), repmat(gains(k, :), n, 1), r.t, r.speed, r.voltage, r.current, load_torque]; %#ok<AGROW>
    end

    file = fopen(fullfile(root, 'data', 'dc_motor_simulink.csv'), 'w');
    fprintf(file, 'Run,Kp,Ki,Kd,Time_s,Speed_rad_s,Voltage_V,Current_A,Load_Nm\n');
    fprintf(file, '%d,%.10g,%.10g,%.10g,%.10g,%.10g,%.10g,%.10g,%.10g\n', rows');
    fclose(file);

    out = fullfile(root, 'results', 'dc_motor');
    if ~exist(out, 'dir')
        mkdir(out);
    end
    plot_runs(rows, names, trace, setup, fullfile(out, 'simulink_response.png'));
    print(['-s' mdl], '-dpng', '-r200', fullfile(out, 'simulink_model.png'));
    fprintf('Saved data/dc_motor_simulink.csv and results/dc_motor/simulink_*.png\n');
end


function J = pack_cost(mdl, X, setup)
    J = zeros(size(X, 1), 1);
    for k = 1:size(X, 1)
        r = simulate(mdl, X(k, :), setup.task.T_end, 0);
        % integral of time x |error|, with the error as a fraction of the speed step
        J(k) = setup.controller.Ts * sum(r.t .* abs(1 - r.speed / setup.task.speed));
    end
end


function r = simulate(mdl, gains, T_end, load_torque)
    in = Simulink.SimulationInput(mdl);
    in = in.setVariable('Kp', gains(1), 'Workspace', mdl);
    in = in.setVariable('Ki', gains(2), 'Workspace', mdl);
    in = in.setVariable('Kd', gains(3), 'Workspace', mdl);
    in = in.setVariable('load_torque', load_torque, 'Workspace', mdl);
    in = in.setModelParameter('StopTime', num2str(T_end));
    out = sim(in);
    r.t = out.speed_log.Time;
    r.speed = out.speed_log.Data(:);
    r.voltage = out.voltage_log.Data(:);
    r.current = out.current_log.Data(:);
end


function plot_runs(rows, names, trace, setup, path)
    colors = [0.60 0.60 0.60; 0.42 0.66 0.87; 0.12 0.31 0.61];
    % painters: with matlab -batch, the default renderer prints the text at half its size on a Retina Mac
    fig = figure('Color', 'w', 'Position', [100 100 900 700], 'Renderer', 'painters');
    tiledlayout(3, 1, 'TileSpacing', 'compact', 'Padding', 'compact');

    nexttile;
    hold on;
    for k = 1:numel(names)
        r = rows(rows(:, 1) == k, :);
        plot(r(:, 5), r(:, 6), 'Color', colors(k, :), 'LineWidth', 1.5);
    end
    plot([0 setup.load_test.T_end], setup.task.speed * [1 1], 'k--');
    grid on;
    ylabel('speed [rad/s]');
    legend(names, 'Location', 'southeast');
    title(sprintf('Speed step, with a load of %g N m at t = %g s', setup.load_test.load, setup.load_test.load_at));

    nexttile;
    hold on;
    for k = 1:numel(names)
        r = rows(rows(:, 1) == k, :);
        stairs(r(:, 5), r(:, 7), 'Color', colors(k, :), 'LineWidth', 1.2);
    end
    grid on;
    ylabel('voltage [V]');
    xlabel('time [s]');

    nexttile;
    best = 1000 * cummin(trace);
    semilogy(best, 'Color', colors(3, :), 'LineWidth', 1.5);
    ylim([0.85 * best(end), 1.15 * best(1)]);
    grid on;
    ylabel('best ITAE [10^{-3} s^2]');
    xlabel('Simulink runs');

    print(fig, '-dpng', '-r200', path);
end
