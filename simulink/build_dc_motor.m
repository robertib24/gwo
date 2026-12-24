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
    % the file of the last build has the same name; it is replaced at the end
    old = warning('off', 'Simulink:Engine:MdlFileShadowing');
    new_system(mdl);
    warning(old);

    % signals run from left to right at a height of 150; the names of the two sums that get
    % feedback from below sit above them
    m = [mdl '/'];
    add_block('simulink/Sources/Step', [m 'Speed step'], 'Position', [30 135 60 165], ...
        'Time', '0', 'Before', '0', 'After', 'speed');
    add_block('simulink/Math Operations/Sum', [m 'Error'], 'Position', [100 140 120 160], ...
        'IconShape', 'round', 'Inputs', '|+-', 'NamePlacement', 'alternate');
    add_block('simulink/Discrete/Zero-Order Hold', [m 'Sampler'], 'Position', [155 135 190 165], ...
        'SampleTime', 'Ts');
    add_block('simulink/Discrete/Discrete PID Controller', [m 'PID'], 'Position', [225 120 305 180], ...
        'Controller', 'PID', 'P', 'Kp', 'I', 'Ki', 'D', 'Kd', 'N', '1/Tf', 'SampleTime', 'Ts', ...
        'IntegratorMethod', 'Forward Euler', 'FilterMethod', 'Backward Euler', ...
        'LimitOutput', 'on', 'UpperSaturationLimit', 'V_max', 'LowerSaturationLimit', '-V_max', ...
        'AntiWindupMode', 'clamping');
    add_block('simulink/Math Operations/Sum', [m 'Voltage'], 'Position', [365 140 385 160], ...
        'IconShape', 'round', 'Inputs', '|+-', 'NamePlacement', 'alternate');
    add_block('simulink/Continuous/Transfer Fcn', [m 'Armature'], 'Position', [420 125 510 175], ...
        'Numerator', '1', 'Denominator', '[L R]');
    add_block('simulink/Math Operations/Gain', [m 'Kt'], 'Position', [570 133 605 167], ...
        'Gain', 'Kt');
    add_block('simulink/Math Operations/Sum', [m 'Torque'], 'Position', [700 140 720 160], ...
        'IconShape', 'round', 'Inputs', '-+|');
    add_block('simulink/Continuous/Transfer Fcn', [m 'Shaft'], 'Position', [755 125 845 175], ...
        'Numerator', '1', 'Denominator', '[J B]');
    add_block('simulink/Math Operations/Gain', [m 'Ke'], 'Position', [570 203 605 237], ...
        'Gain', 'Ke', 'Orientation', 'left');
    add_block('simulink/Sources/Step', [m 'Load torque'], 'Position', [645 45 675 75], ...
        'Time', 'load_at', 'Before', '0', 'After', 'load_torque');

    logged = {'speed_log', [930 135 1000 165]; 'voltage_log', [350 45 420 75]; 'current_log', [545 45 615 75]};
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
        'Kt/1',          'Torque/2'
        'Torque/1',      'Shaft/1'
        'Shaft/1',       'speed_log/1'
        };
    for k = 1:size(wires, 1)
        add_line(mdl, wires{k, 1}, wires{k, 2});
    end

    % lines with corners. The back-EMF loop lies inside the speed loop, so nothing crosses.
    bent = {
        [325 150; 325 60; 345 60]             % voltage to voltage_log
        [525 150; 525 60; 540 60]             % current to current_log
        [680 60; 710 60; 710 135]             % load torque to Torque
        [870 150; 870 220; 610 220]           % speed to Ke
        [565 220; 375 220; 375 165]           % Ke to Voltage
        [895 150; 895 270; 110 270; 110 165]  % speed to Error
        };
    for k = 1:numel(bent)
        add_line(mdl, bent{k});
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
    % keep the user name of this computer out of the file
    set_param(mdl, 'Creator', '', 'ModifiedByFormat', '');
    save_system(mdl, fullfile(here, [mdl '.slx']));
end
