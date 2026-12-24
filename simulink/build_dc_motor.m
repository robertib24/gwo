function mdl = build_dc_motor(setup)
%BUILD_DC_MOTOR  Create dc_motor_pid.slx: a DC motor with a digital PID speed controller.
%   The numbers come from data/dc_motor.json and are kept in the model workspace, so the
%   model can be opened and run on its own. problems/dc_motor.py solves the same loop.

    here = fileparts(mfilename('fullpath'));
    if nargin < 1
        setup = jsondecode(fileread(fullfile(here, '..', 'data', 'dc_motor.json')));
    end

    mdl = 'dc_motor_pid';
    load_system('simulink');
    if bdIsLoaded(mdl)
        close_system(mdl, 0);
    end
    new_system(mdl);

    m = [mdl '/'];
    add_block('simulink/Sources/Step', [m 'Speed step'], 'Position', [30 135 60 165], ...
        'Time', '0', 'Before', '0', 'After', 'speed');
    add_block('simulink/Math Operations/Sum', [m 'Error'], 'Position', [95 140 115 160], ...
        'IconShape', 'round', 'Inputs', '|+-');
    add_block('simulink/Discrete/Zero-Order Hold', [m 'Sampler'], 'Position', [145 135 180 165], ...
        'SampleTime', 'Ts');
    add_block('simulink/Discrete/Discrete PID Controller', [m 'PID'], 'Position', [215 120 295 180], ...
        'Controller', 'PID', 'P', 'Kp', 'I', 'Ki', 'D', 'Kd', 'N', '1/Tf', 'SampleTime', 'Ts', ...
        'IntegratorMethod', 'Forward Euler', 'FilterMethod', 'Backward Euler', ...
        'LimitOutput', 'on', 'UpperSaturationLimit', 'V_max', 'LowerSaturationLimit', '-V_max', ...
        'AntiWindupMode', 'clamping');
    add_block('simulink/Math Operations/Sum', [m 'Voltage'], 'Position', [350 140 370 160], ...
        'IconShape', 'round', 'Inputs', '|+-');
    add_block('simulink/Continuous/Transfer Fcn', [m 'Armature'], 'Position', [405 128 485 172], ...
        'Numerator', '1', 'Denominator', '[L R]');
    add_block('simulink/Math Operations/Gain', [m 'Kt'], 'Position', [560 133 595 167], ...
        'Gain', 'Kt');
    add_block('simulink/Math Operations/Sum', [m 'Torque'], 'Position', [665 140 685 160], ...
        'IconShape', 'round', 'Inputs', '-+|');
    add_block('simulink/Continuous/Transfer Fcn', [m 'Shaft'], 'Position', [720 128 800 172], ...
        'Numerator', '1', 'Denominator', '[J B]');
    add_block('simulink/Math Operations/Gain', [m 'Ke'], 'Position', [560 213 595 247], ...
        'Gain', 'Ke', 'Orientation', 'left');
    add_block('simulink/Sources/Step', [m 'Load torque'], 'Position', [620 45 650 75], ...
        'Time', 'load_at', 'Before', '0', 'After', 'load_torque');

    logged = {'speed_log', [880 135 950 165]; 'voltage_log', [330 45 400 75]; 'current_log', [515 45 585 75]};
    for k = 1:size(logged, 1)
        add_block('simulink/Sinks/To Workspace', [m logged{k, 1}], 'Position', logged{k, 2}, ...
            'VariableName', logged{k, 1}, 'SaveFormat', 'Timeseries', 'SampleTime', 'Ts');
    end

    wires = {
        'Speed step/1',  'Error/1'
        'Error/1',       'Sampler/1'
        'Sampler/1',     'PID/1'
        'PID/1',         'Voltage/1'
        'Voltage/1',     'Armature/1'
        'Armature/1',    'Kt/1'
        'Load torque/1', 'Torque/1'
        'Kt/1',          'Torque/2'
        'Torque/1',      'Shaft/1'
        'Shaft/1',       'speed_log/1'
        'Shaft/1',       'Ke/1'
        'Ke/1',          'Voltage/2'
        'Shaft/1',       'Error/2'
        'PID/1',         'voltage_log/1'
        'Armature/1',    'current_log/1'
        };
    for k = 1:size(wires, 1)
        add_line(mdl, wires{k, 1}, wires{k, 2}, 'autorouting', 'on');
    end

    values = setup.motor;
    values.V_max = setup.supply.V_max;
    values.Ts = setup.controller.Ts;
    values.Tf = setup.controller.Tf;
    values.speed = setup.task.speed;
    values.load_at = setup.load_test.load_at;
    values.load_torque = 0;  % no load unless a script asks for it
    values.Kp = 1;
    values.Ki = 1;
    values.Kd = 0;
    workspace = get_param(mdl, 'ModelWorkspace');
    names = fieldnames(values);
    for k = 1:numel(names)
        assignin(workspace, names{k}, values.(names{k}));
    end

    % the motor is linear and not stiff; the tolerances keep the solver error far below 1e-3 rad/s
    set_param(mdl, 'Solver', 'ode45', 'RelTol', '1e-7', 'AbsTol', '1e-9', ...
        'StopTime', num2str(setup.task.T_end));
    save_system(mdl, fullfile(here, [mdl '.slx']));
end
